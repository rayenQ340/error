/*

const express = require("express");
const router = express.Router();
const DeviceData = require("../models/DeviceData");

// GET /api/devices/:appId/:deviceId/history?range=24h&limit=500
router.get("/:appId/:deviceId/history", async (req, res) => {
  try {
    const { appId, deviceId } = req.params;
    let { range = "24h", limit = 500 } = req.query;

    // Validate limit
    limit = Math.min(parseInt(limit) || 500, 5000); // max 5000

    // Convert range into Date
    const now = new Date();
    let since = new Date(now);

    if (typeof range === "string" && range.match(/^\d+[hd]$/)) {
      const num = parseInt(range);
      if (range.endsWith("h")) {
        since.setHours(now.getHours() - num);
      } else if (range.endsWith("d")) {
        since.setDate(now.getDate() - num);
      }
    } else {
      // fallback: 24h
      since.setHours(now.getHours() - 24);
    }

    const data = await DeviceData.find({
      appId,
      deviceId,
      ts: { $gte: since },
    })
      .sort({ ts: 1 })
      .limit(limit)
      .select("ts value -_id");

    res.status(200).json({
      success: true,
      count: data.length,
      range,
      data,
    });
  } catch (err) {
    console.error("Device history error:", err);
    res.status(500).json({ success: false, message: "Failed to load device history" });
  }
});

module.exports = router;
*/