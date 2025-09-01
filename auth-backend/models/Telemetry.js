// models/Telemetry.js
const mongoose = require("mongoose");

const telemetrySchema = new mongoose.Schema(
  {
    deviceId: {
      type: String,
      required: true,
      index: true,
      uppercase: true,
      trim: true,
    },
    value: { type: Number, required: true },
    ts: { type: Date, default: Date.now, index: true },

    raw: {},                 // optional original payload
    unit: { type: String },  // optional; can mirror Device.unit
  },
  { timestamps: true }
);

telemetrySchema.index({ deviceId: 1, ts: -1 });

module.exports = mongoose.model("Telemetry", telemetrySchema);
