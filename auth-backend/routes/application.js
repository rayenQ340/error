// routes/application.js
const express = require("express");
const router = express.Router();
const Application = require("../models/Application");

// ---------- GET all applications (optionally by userId) ----------
router.get("/", async (req, res) => {
  try {
    const { userId } = req.query;
    const query = userId ? { userId } : {};

    const apps = await Application.find(query).sort({ createdAt: -1 });
    res.json(apps); // always return array, even if empty
  } catch (error) {
    res.status(500).json({ message: "Error fetching applications", error: error.message });
  }
});

// ---------- GET single application ----------
router.get("/:id", async (req, res) => {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ message: "Application not found" });
    res.json(app);
  } catch (error) {
    res.status(500).json({ message: "Error fetching application", error: error.message });
  }
});

// ---------- CREATE new application ----------
router.post("/", async (req, res) => {
  try {
    const { name, description, userId } = req.body;
    if (!name || !userId) {
      return res.status(400).json({ message: "Name and userId are required" });
    }

    const existingApp = await Application.findOne({ userId, name });
    if (existingApp) {
      return res.status(400).json({ message: "Application name already exists for this user" });
    }

    const newApplication = new Application({ name, description, userId });
    await newApplication.save();
    res.status(201).json(newApplication);
  } catch (error) {
    res.status(400).json({ message: "Error creating application", error: error.message });
  }
});

// ---------- UPDATE application ----------
router.put("/:id", async (req, res) => {
  try {
    const { name, description } = req.body;

    const app = await Application.findByIdAndUpdate(
      req.params.id,
      { name, description },
      { new: true, runValidators: true }
    );

    if (!app) return res.status(404).json({ message: "Application not found" });
    res.json(app);
  } catch (error) {
    res.status(400).json({ message: "Error updating application", error: error.message });
  }
});

// ---------- DELETE application ----------
router.delete("/:id", async (req, res) => {
  try {
    const app = await Application.findByIdAndDelete(req.params.id);
    if (!app) return res.status(404).json({ message: "Application not found" });
    res.json({ message: "Application deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Error deleting application", error: error.message });
  }
});

module.exports = router;
