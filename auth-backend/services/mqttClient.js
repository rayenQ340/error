// mqttClient.js
const mqtt = require("mqtt");
const DeviceData = require("./models/DeviceData"); // schema for storing device readings

// Connect to your broker (local or cloud broker)
const client = mqtt.connect("mqtt://localhost:1884"); 

client.on("connect", () => {
  console.log("✅ Connected to MQTT broker");
  // subscribe to all devices topic
  client.subscribe("devices/+/+/data", (err) => {
    if (!err) console.log("📡 Subscribed to devices data topic");
    else console.error("❌ MQTT subscribe error:", err);
  });
});

client.on("message", async (topic, message) => {
  try {
    // Example topic: devices/{appId}/{deviceId}/data
    const parts = topic.split("/");
    const appId = parts[1];
    const deviceId = parts[2];

    // Payload expected as JSON: { value: 42, ts: "2025-08-31T08:30:00Z" }
    const payload = JSON.parse(message.toString());

    const entry = new DeviceData({
      appId,
      deviceId,
      value: payload.value,
      ts: payload.ts ? new Date(payload.ts) : new Date(),
    });

    await entry.save();
    console.log(`💾 Stored data from device ${deviceId}:`, payload.value);
  } catch (err) {
    console.error("❌ Error processing MQTT message:", err);
  }
});

module.exports = client;
