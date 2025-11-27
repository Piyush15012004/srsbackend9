import express from "express";
import Visit from "../models/Visit.js";
import { employeeAuth } from "../middleware/employeeAuth.js";
const router = express.Router();

// ===============================
// GET all visits by attendanceId
// ===============================
router.get("/attendance/:attendanceId", async(req, res) => {
    try {
        const attendanceId = req.params.attendanceId;

        const visits = await Visit.find({ attendance_id: attendanceId }).sort({ submitted_at: 1 });

        const formattedVisits = visits.map((v) => ({
            _id: v._id, // use _id for frontend
            attendance_id: v.attendance_id,
            client_unique_code: v.client_unique_code,
            client_mobile_no: v.client_mobile_no,
            tagging: v.tagging,
            words: v.words,
            manual_remarks: v.manual_remarks,
            reminder_time: v.reminder_time,
            meter_reading: v.meter_reading,
            previous_reading: v.previous_reading,
            km_difference: v.km_difference,
            status: v.status,
            submitted_at: v.submitted_at,
        }));

        res.json({ success: true, visits: formattedVisits });
    } catch (err) {
        console.error("Error fetching visits:", err);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// POST a new visit
router.post("/", async(req, res) => {
    try {
        const {
            attendance_id,
            client_unique_code,
            client_mobile_no,
            tagging,
            words,
            manual_remarks,
            reminder_time,
            meter_reading,
            previous_reading,
            km_difference,
            status,
        } = req.body;

        const visit = new Visit({
            attendance_id,
            client_unique_code,
            client_mobile_no,
            tagging,
            words,
            manual_remarks,
            reminder_time,
            meter_reading,
            previous_reading,
            km_difference,
            status,
            submitted_at: new Date(),
        });

        await visit.save();

        res.json({ success: true, visit });
    } catch (err) {
        console.error("Error creating visit:", err);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// UPDATE visit status
router.put("/:visitId/status", async(req, res) => {
    try {
        const { visitId } = req.params;
        const { status } = req.body;

        const visit = await Visit.findByIdAndUpdate(visitId, { status }, { new: true });

        res.json({ success: true, visit });
    } catch (err) {
        console.error("Error updating visit status:", err);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// ===============================
// GET VISITS BY ATTENDANCE ID
// ===============================
router.get("/attendance/:attendanceId", employeeAuth, async(req, res) => {
    const { attendanceId } = req.params;

    if (!attendanceId) {
        return res.status(400).json({ success: false, error: "Attendance ID required" });
    }

    try {
        // Fetch all visits for this attendance ID
        const visits = await Visit.find({ attendance_id: attendanceId }).sort({ submitted_at: 1 });

        res.json(visits);
    } catch (err) {
        console.error("Error fetching visits:", err);
        res.status(500).json({ success: false, error: "Failed to fetch visits" });
    }
});

export default router;