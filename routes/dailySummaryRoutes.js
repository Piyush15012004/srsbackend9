import express from "express";
import Attendance from "../models/Attendance.js";
import Visit from "../models/Visit.js";
import { employeeAuth } from "../middleware/employeeAuth.js";

const router = express.Router();

/*
|--------------------------------------------------------------------------
| GET DAILY SUMMARY (Check-in, Check-out, Total KM, Total Clients)
|--------------------------------------------------------------------------
| FRONTEND USES THIS ROUTE:
| GET /attendance/daily-summary/:employeeId
|--------------------------------------------------------------------------
*/

router.get("/daily-summary/:employeeId", employeeAuth, async(req, res) => {
    try {
        const { employeeId } = req.params;

        // Find today's date range
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);

        // Find today's attendance
        const attendance = await Attendance.findOne({
            employeeId,
            checkInTime: { $gte: todayStart, $lte: todayEnd }
        });

        if (!attendance) {
            return res.json({
                success: true,
                summary: null,
                message: "No attendance found for today"
            });
        }

        // Fetch visits for this attendance
        const visits = await Visit.find({
            attendance_id: attendance._id
        }).sort({ submitted_at: 1 });

        // --------------------------
        // CALCULATE TOTAL KM
        // --------------------------
        let totalKm = 0;
        let lastReading = attendance.meterStart || 0;

        visits.forEach((v) => {
            if (v.meter_reading) {
                totalKm += v.meter_reading - lastReading;
                lastReading = v.meter_reading;
            }
        });

        if (attendance.meterEnd) {
            totalKm += attendance.meterEnd - lastReading;
        }

        // --------------------------
        // CALCULATE WORKING HOURS
        // --------------------------
        let totalHours = 0;

        if (attendance.checkInTime && attendance.checkOutTime) {
            const diff = new Date(attendance.checkOutTime) - new Date(attendance.checkInTime);
            totalHours = diff / (1000 * 60 * 60); // hours
        }

        return res.json({
            success: true,
            summary: {
                date: attendance.date,
                checkInTime: attendance.checkInTime,
                checkOutTime: attendance.checkOutTime || null,
                total_hours: totalHours.toFixed(2),
                visits_count: visits.length,
                total_kilometers: totalKm.toFixed(1),
                start_meter: attendance.meterStart || null,
                end_meter: attendance.meterEnd || null
            }
        });

    } catch (err) {
        console.error("DAILY SUMMARY ERROR:", err);
        res.status(500).json({ success: false, error: "Server error" });
    }
});

export default router;