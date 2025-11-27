import express from "express";
import Attendance from "../models/Attendance.js";
import Visit from "../models/Visit.js";
import { employeeAuth } from "../middleware/employeeAuth.js";
import multer from "multer";

const router = express.Router();
const upload = multer();

/*
|--------------------------------------------------------------------------
| EMPLOYEE CHECK-IN (NO IMAGE UPLOAD)
|--------------------------------------------------------------------------
*/

router.post("/checkin", employeeAuth, async(req, res) => {
    try {
        const employee = req.employee;

        // Prevent check-in if employee is inactive
        if (employee.is_active === false) {
            return res.status(403).json({
                success: false,
                error: "You are inactive. Contact your employer to activate your account.",
            });
        }

        const meterReading = parseFloat(req.body.meterReading);
        if (isNaN(meterReading)) {
            return res.status(400).json({
                success: false,
                error: "Meter reading is required",
            });
        }

        const today = new Date().toISOString().split("T")[0];

        const existing = await Attendance.findOne({
            employeeId: employee._id,
            date: today,
        });

        if (existing) {
            return res.status(400).json({
                success: false,
                error: "Already checked in today",
                attendance: existing,
            });
        }

        const attendance = new Attendance({
            employeeId: employee._id,
            date: today,
            checkInTime: new Date(),
            meterStart: meterReading,
            status: "active",
            is_completed: false,
        });

        await attendance.save();

        return res.json({
            success: true,
            message: "Check-in successful",
            attendance,
        });
    } catch (err) {
        console.error("CHECK-IN ERROR:", err);
        return res.status(500).json({ success: false, error: "Server error" });
    }
});
/*
|--------------------------------------------------------------------------
| TODAY'S ATTENDANCE
|--------------------------------------------------------------------------
*/
router.get("/today/:employeeId", employeeAuth, async(req, res) => {
    try {
        const employeeId = req.params.employeeId;
        const today = new Date().toISOString().split("T")[0];

        const attendance = await Attendance.findOne({
            employeeId,
            date: today,
        });

        return res.json({
            success: true,
            attendance: attendance || null,
        });
    } catch (err) {
        console.error("TODAY ATTENDANCE ERROR:", err);
        return res.status(500).json({ success: false, error: "Server error" });
    }
});

/*
|--------------------------------------------------------------------------
| CHECKOUT / END DAY (NO IMAGE UPLOAD)
|--------------------------------------------------------------------------
*/
router.post(
    "/complete/:attendanceId",
    employeeAuth,
    upload.none(),
    async(req, res) => {
        try {
            const employee = req.employee;

            if (employee.status === "inactive") {
                return res.status(403).json({
                    success: false,
                    error: "You are inactive. Contact employer.",
                });
            }

            const attendanceId = req.params.attendanceId;
            const attendance = await Attendance.findById(attendanceId);

            if (!attendance) {
                return res.status(404).json({
                    success: false,
                    error: "Attendance not found",
                });
            }

            const meterEnd = parseFloat(req.body.meterEnd);
            if (isNaN(meterEnd)) {
                return res.status(400).json({
                    success: false,
                    error: "End meter reading is required",
                });
            }

            attendance.meterEnd = meterEnd;
            attendance.checkOutTime = new Date();
            attendance.status = "completed";
            attendance.is_completed = true;

            await attendance.save();

            return res.json({
                success: true,
                message: "Checkout successful",
                attendance,
            });
        } catch (err) {
            console.error("CHECKOUT ERROR:", err);
            return res.status(500).json({ success: false, error: "Server error" });
        }
    }
);

/*
|--------------------------------------------------------------------------
| TOGGLE ATTENDANCE STATUS (ACTIVE / INACTIVE)
|--------------------------------------------------------------------------
*/
router.post("/toggle-status/:attendanceId", employeeAuth, async(req, res) => {
    try {
        const attendanceId = req.params.attendanceId;
        const attendance = await Attendance.findById(attendanceId);

        if (!attendance) {
            return res.status(404).json({
                success: false,
                error: "Attendance not found",
            });
        }

        attendance.status = attendance.status === "active" ? "inactive" : "active";
        await attendance.save();

        return res.json({
            success: true,
            message: `Status updated to ${attendance.status}`,
            attendance,
        });
    } catch (err) {
        console.error("TOGGLE STATUS ERROR:", err);
        return res.status(500).json({ success: false, error: "Server error" });
    }
});

/*
|--------------------------------------------------------------------------
| GET ALL ATTENDANCE RECORDS
|--------------------------------------------------------------------------
*/
router.get("/all", async(req, res) => {
    try {
        const records = await Attendance.find()
            .populate("employeeId", "_id full_name employee_id_number status")
            .sort({ date: -1, checkInTime: -1 });

        const data = [];

        for (const rec of records) {
            const visitsCount = await Visit.countDocuments({ attendance_id: rec._id });

            const totalHours = rec.checkOutTime ?
                (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / 3600000 :
                0;

            const distance =
                rec.meterEnd && rec.meterStart ? rec.meterEnd - rec.meterStart : 0;

            data.push({
                id: rec._id,
                date: rec.date,
                login_time: rec.checkInTime,
                logout_time: rec.checkOutTime,
                total_hours: totalHours,
                total_kilometers: distance,
                visits_count: visitsCount,
                status: rec.status,
                employee: rec.employeeId || {
                    _id: null,
                    full_name: "Unknown",
                    employee_id_number: "-",
                    status: "inactive",
                },
            });
        }

        return res.json({ success: true, records: data });
    } catch (err) {
        console.error("FETCH ALL ATTENDANCE ERROR:", err);
        return res.status(500).json({ success: false, error: "Server error" });
    }
});
router.get("/summary/:employeeId", employeeAuth, async(req, res) => {
    try {
        const { employeeId } = req.params;

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);

        const attendance = await Attendance.findOne({
            employee: employeeId,
            login_time: { $gte: todayStart, $lte: todayEnd }
        });

        if (!attendance) {
            return res.json({ success: true, summary: null });
        }

        const visits = await Visit.find({ attendance_id: attendance._id });

        let totalKm = 0;
        let last = attendance.start_meter_reading || 0;

        visits.forEach(v => {
            if (v.meter_reading) {
                totalKm += v.meter_reading - last;
                last = v.meter_reading;
            }
        });

        let totalHours = 0;
        if (attendance.login_time && attendance.logout_time) {
            totalHours = (new Date(attendance.logout_time) - new Date(attendance.login_time)) / (1000 * 60 * 60);
        }

        res.json({
            success: true,
            summary: {
                login_time: attendance.login_time,
                logout_time: attendance.logout_time,
                total_hours: totalHours,
                total_kilometers: totalKm,
                visits_count: visits.length
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false });
    }
});

export default router;