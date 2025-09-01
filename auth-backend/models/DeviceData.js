const mongoose = require("mongoose");

const DeviceDataSchema = new mongoose.Schema({
  appId: { type: mongoose.Schema.Types.ObjectId, ref: "Application", required: true },
  deviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", required: true },
  value: { type: Number, required: true },
  ts: { type: Date, default: Date.now },
});

module.exports = mongoose.model("DeviceData", DeviceDataSchema);
