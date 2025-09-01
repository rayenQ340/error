/*
// routes/appDevice.js
const express = require("express");
const router = express.Router();
const Device = require("../models/Device");
const Application = require("../models/Application");
const Telemetry = require("../models/Telemetry");

// ---------- helpers ----------
function parseRangeToMs(range = "24h") {
  const m = String(range).match(/^(\d+)(h|d)$/i);
  if (!m) return 24 * 3600 * 1000;
  const n = Number(m[1]);
  return m[2].toLowerCase() === "d" ? n * 24 * 3600 * 1000 : n * 3600 * 1000;
}

async function assertApp(appId) {
  const app = await Application.findById(appId);
  if (!app) {
    const err = new Error("Application not found");
    err.status = 404;
    throw err;
  }
  return app;
}

async function findDeviceInApp(appId, deviceIdOrDbId) {
  const byPublic = await Device.findOne({
    applicationId: appId,
    deviceId: String(deviceIdOrDbId).toUpperCase(),
  });
  if (byPublic) return byPublic;
  return Device.findOne({ applicationId: appId, _id: deviceIdOrDbId });
}

// ----- ID routes (must be first to avoid collision with :applicationId) -----

// Fetch one device by Mongo _id (used by edit modal)
router.get("/by-id/:id", async (req, res) => {
  try {
    const dev = await Device.findById(req.params.id);
    if (!dev) return res.status(404).json({ message: "Device not found" });
    res.json(dev);
  } catch (e) {
    res.status(500).json({ message: "Error loading device", error: e.message });
  }
});

// Update by Mongo _id (used by edit modal)
router.put("/by-id/:id", async (req, res) => {
  try {
    const { name, deviceType, mqttTopic, unit, status } = req.body;
    
    const dev = await Device.findByIdAndUpdate(
      req.params.id, 
      { name, deviceType, mqttTopic, unit, status },
      { new: true, runValidators: true }
    );
    
    if (!dev) return res.status(404).json({ message: "Device not found" });
    res.json(dev);
  } catch (e) {
    res.status(400).json({ message: "Error updating device", error: e.message });
  }
});

// Delete by Mongo _id
router.delete("/by-id/:id", async (req, res) => {
  try {
    const dev = await Device.findByIdAndDelete(req.params.id);
    if (!dev) return res.status(404).json({ message: "Device not found" });
    res.json({ message: "Device deleted successfully" });
  } catch (e) {
    res.status(500).json({ message: "Error deleting device", error: e.message });
  }
});

// ---------- device detail & history (scoped to app) ----------

// History must come before generic :deviceId
// GET /api/devices/:applicationId/:deviceId/history?range=24h&limit=2000
router.get("/:applicationId/:deviceId/history", async (req, res) => {
  try {
    const { applicationId, deviceId } = req.params;
    const { range = "24h", limit = 2000 } = req.query;

    await assertApp(applicationId);
    const dev = await findDeviceInApp(applicationId, deviceId);
    if (!dev) return res.status(404).json({ message: "Device not found in this application" });

    const since = new Date(Date.now() - parseRangeToMs(range));

    const data = await Telemetry.find(
      { deviceId: dev.deviceId.toUpperCase(), ts: { $gte: since } },
      { _id: 0, ts: 1, value: 1 }
    )
      .sort({ ts: 1 })
      .limit(Number(limit));

    res.json(data);
  } catch (error) {
    res.status(500).json({ message: "Error loading history", error: error.message });
  }
});

// Get one device
router.get("/:applicationId/:deviceId", async (req, res) => {
  try {
    const { applicationId, deviceId } = req.params;
    await assertApp(applicationId);
    const dev = await findDeviceInApp(applicationId, deviceId);
    if (!dev) return res.status(404).json({ message: "Device not found in this application" });
    res.json(dev);
  } catch (error) {
    res
      .status(error.status || 500)
      .json({ message: "Error fetching device", error: error.message });
  }
});

// ---------- list / create for a specific application ----------
router.get("/:applicationId", async (req, res) => {
  try {
    const { applicationId } = req.params;
    await assertApp(applicationId);
    const devices = await Device.find({ applicationId }).sort({ createdAt: -1 });
    res.json(devices);
  } catch (error) {
    res
      .status(error.status || 500)
      .json({ message: "Error fetching devices", error: error.message });
  }
});

router.post("/:applicationId", async (req, res) => {
  try {
    const { applicationId } = req.params;
    const { name, deviceId, deviceType, mqttTopic, unit } = req.body;

    await assertApp(applicationId);

    if (!name || !deviceId || !deviceType || !mqttTopic) {
      return res.status(400).json({
        message: "Name, deviceId, deviceType and mqttTopic are required"
      });
    }

    const existingDevice = await Device.findOne({
      applicationId,
      deviceId: deviceId.toUpperCase()
    });
    if (existingDevice) {
      return res.status(400).json({ message: "Device ID already exists in this application" });
    }

    const newDevice = new Device({
      name,
      deviceId: deviceId.toUpperCase(),
      deviceType,
      mqttTopic,
      unit,
      applicationId
    });

    await newDevice.save();
    res.status(201).json(newDevice);
  } catch (error) {
    res.status(400).json({ message: "Error creating device", error: error.message });
  }
});

// ---------- guarded update/delete with app in path ----------
router.put("/:applicationId/:deviceId", async (req, res) => {
  try {
    const { applicationId, deviceId } = req.params;
    const { name, deviceType, mqttTopic, unit, status } = req.body;
    
    await assertApp(applicationId);
    const dev = await findDeviceInApp(applicationId, deviceId);
    if (!dev) return res.status(404).json({ message: "Device not found in this application" });

    if (name !== undefined) dev.name = name;
    if (deviceType !== undefined) dev.deviceType = deviceType;
    if (mqttTopic !== undefined) dev.mqttTopic = mqttTopic;
    if (unit !== undefined) dev.unit = unit;
    if (status !== undefined) dev.status = status;

    await dev.save();
    res.json(dev);
  } catch (error) {
    res.status(400).json({ message: "Error updating device", error: error.message });
  }
});

router.delete("/:applicationId/:deviceId", async (req, res) => {
  try {
    const { applicationId, deviceId } = req.params;
    await assertApp(applicationId);
    const dev = await findDeviceInApp(applicationId, deviceId);
    if (!dev) return res.status(404).json({ message: "Device not found in this application" });

    await dev.deleteOne();
    res.json({ message: "Device deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Error deleting device", error: error.message });
  }
});

module.exports = router;
*/