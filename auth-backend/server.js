// server.js

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoSanitize = require("express-mongo-sanitize");
const hpp = require("hpp");
const path = require("path");
const mqtt = require("mqtt");

// Load environment variables
dotenv.config({ path: path.join(__dirname, ".env") });

// Initialize Express app
const app = express();

// ------------------- CORS -------------------
app.use(
  cors({
    origin: "http://127.0.0.1:5500",
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.options("*", cors()); // handle preflight requests

// ------------------- Security middlewares -------------------
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "script-src": ["'self'", "'unsafe-eval'"], // allows eval() (if needed)
      },
    },
  })
);
app.use(hpp());
app.use(mongoSanitize());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
});
app.use(limiter);

// ------------------- Parsers -------------------
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

// ------------------- Static files -------------------
app.use(express.static(path.join(__dirname, "public")));

// ------------------- Import routes safely -------------------
function safeRequire(name, file) {
  try {
    const mod = require(file);
    console.log(`✅ ${name} loaded -> type:`, typeof mod);
    return mod;
  } catch (err) {
    console.error(`❌ Error loading ${name}:`, err);
    return null;
  }
}

const authRoutes = safeRequire("authRoutes", "./routes/auth");
const applicationRoutes = safeRequire("applicationRoutes", "./routes/application");
const deviceRoutes = safeRequire("deviceRoutes", "./routes/appDevice");
const readDataRoutes = safeRequire("readDataRoutes", "./routes/readData");

// ------------------- API routes -------------------
if (authRoutes) app.use("/api/v1/auth", authRoutes);
if (applicationRoutes) app.use("/api/v1/applications", applicationRoutes);
if (deviceRoutes) app.use("/api/v1/devices", deviceRoutes);
if (readDataRoutes) app.use("/api/v1/readData", readDataRoutes);

// ------------------- Database connection -------------------
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ MongoDB Connected...");
  } catch (err) {
    console.error("❌ MongoDB Connection Error:", err.message);
    process.exit(1);
  }
};

// ------------------- Route logger -------------------
const listRoutes = (app) => {
  if (!app._router || !app._router.stack) {
    console.log("⚠️ No routes registered yet");
    return;
  }

  console.log("\n🔍 Registered routes:");

  const printStack = (stack, basePath = "") => {
    stack.forEach((middleware) => {
      if (middleware.route) {
        const methods = Object.keys(middleware.route.methods)
          .map((m) => m.toUpperCase())
          .join(",");
        console.log(`${methods} -> ${basePath}${middleware.route.path}`);
      } else if (middleware.name === "router" && middleware.handle.stack) {
        const path = middleware.regexp?.source
          .replace("\\/?", "")
          .replace("(?=\\/|$)", "")
          .replace("^", "")
          .replace("$", "")
          .replace(/\\\//g, "/");
        printStack(middleware.handle.stack, basePath + (path !== "" ? "/" + path : ""));
      }
    });
  };

  printStack(app._router.stack);
  console.log("-------------------------------------------------\n");
};

// Call after all routes registered
setImmediate(() => listRoutes(app));

// ------------------- Health check -------------------
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "API is healthy",
    timestamp: new Date(),
  });
});

// ------------------- Root test route -------------------
app.get("/", (req, res) => {
  res.json({
    status: "success",
    message: "Authentication API is running!",
    version: "1.0.0",
    documentation: "/api/v1/docs",
  });
});

// ------------------- 404 handler -------------------
app.all("*", (req, res) => {
  res.status(404).json({
    status: "error",
    message: `Can't find ${req.originalUrl} on this server!`,
  });
});

// ------------------- Global error handler -------------------
app.use((err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || "error";

  if (process.env.NODE_ENV === "development") {
    console.error("Error:", err.stack);
  }

  res.status(err.statusCode).json({
    status: err.status,
    message: err.message,
    ...(process.env.NODE_ENV === "development" && { error: err.stack }),
  });
});

// ------------------- Server startup -------------------
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
    });

    // --- MQTT CONNECTION ---
    const mqttClient = mqtt.connect("mqtt://localhost:1884");

    mqttClient.on("connect", () => {
      console.log("📡 Connected to Mosquitto (port 1884)");
      mqttClient.subscribe("devices/+/+/data", (err) => {
        if (err) console.error("❌ MQTT subscribe error:", err);
        else console.log("✅ Subscribed to devices/+/+/data");
      });
    });

    mqttClient.on("message", (topic, message) => {
      try {
        const parts = topic.split("/");
        const appId = parts[1];
        const deviceId = parts[2];
        const payload = JSON.parse(message.toString());
        console.log(`📥 Data received from ${deviceId}:`, payload);

        // TODO: Save into MongoDB
      } catch (err) {
        console.error("❌ Error processing MQTT message:", err);
      }
    });

    process.on("unhandledRejection", (err) => {
      console.error("Unhandled Rejection! Shutting down...");
      console.error(err.name, err.message);
      server.close(() => process.exit(1));
    });

    process.on("uncaughtException", (err) => {
      console.error("Uncaught Exception! Shutting down...");
      console.error(err.name, err.message);
      process.exit(1);
    });
  } catch (err) {
    console.error("Server startup error:", err);
    process.exit(1);
  }
};

startServer();

module.exports = app;
