import express from "express";
import bcrypt from "bcryptjs";
import Employee from "../models/Employee.js";
import { auth } from "../middleware/auth.js";

const router = express.Router();

/* -------------------------------------------------------
   Load Fixed Employers from .env
--------------------------------------------------------*/
const FIXED_EMPLOYERS = [];
if (process.env.FIXED_EMPLOYER_1_EMAIL)
    FIXED_EMPLOYERS.push(process.env.FIXED_EMPLOYER_1_EMAIL.toLowerCase());
if (process.env.FIXED_EMPLOYER_2_EMAIL)
    FIXED_EMPLOYERS.push(process.env.FIXED_EMPLOYER_2_EMAIL.toLowerCase());

/* -------------------------------------------------------
   Middleware: Only fixed employers can access
--------------------------------------------------------*/
function checkEmployer(req, res, next) {
    if (!req.user || !req.user.email)
        return res.status(401).json({ error: "Unauthorized" });

    const email = req.user.email.toLowerCase();
    if (!FIXED_EMPLOYERS.includes(email))
        return res.status(403).json({ error: "Access denied (Not a fixed employer)" });

    next();
}

/* -------------------------------------------------------
   GET ALL EMPLOYEES
--------------------------------------------------------*/
router.get("/", auth, checkEmployer, async(req, res) => {
    try {
        const employees = await Employee.find().sort({ createdAt: -1 });
        res.json(employees);
    } catch (err) {
        console.error("FETCH EMPLOYEES ERROR:", err);
        res.status(500).json({ error: "Failed to fetch employees" });
    }
});

/* -------------------------------------------------------
   CREATE EMPLOYEE
--------------------------------------------------------*/
router.post("/", auth, checkEmployer, async(req, res) => {
    try {
        let { full_name, email, phone, password, employee_id, bike, serials } = req.body;

        if (!full_name || !email || !password || !bike) {
            return res.status(400).json({ error: "Missing required fields" });
        }

        // Check for duplicate email
        const existing = await Employee.findOne({ email });
        if (existing)
            return res.status(400).json({ error: "Email already exists" });

        // Auto-generate employee_id_number if not provided
        const employeeIdNumber = employee_id || `EMP-${Date.now()}`;

        const hashedPassword = await bcrypt.hash(password, 10);

        const employee = await Employee.create({
            full_name,
            email,
            phone,
            password: hashedPassword,
            employee_id_number: employeeIdNumber,
            bike_number: bike,
            serials: Array.isArray(serials) ? serials : [],
            is_active: true, // default active
        });

        res.json({ message: "Employee created successfully", employee });
    } catch (err) {
        console.error("EMPLOYEE CREATE ERROR:", err);

        if (err.code === 11000) {
            return res
                .status(400)
                .json({ error: "Duplicate value exists", details: err.keyValue });
        }

        res.status(400).json({ error: "Employee creation failed", message: err.message });
    }
});

/* -------------------------------------------------------
   UPDATE EMPLOYEE
--------------------------------------------------------*/
router.put("/:id", auth, checkEmployer, async(req, res) => {
    try {
        const { full_name, email, phone, password, employee_id, bike, serials } = req.body;

        const updateData = {
            full_name,
            email,
            phone,
            employee_id_number: employee_id,
            bike_number: bike,
            serials: Array.isArray(serials) ? serials : [],
        };

        if (password) {
            updateData.password = await bcrypt.hash(password, 10);
        }

        const updated = await Employee.findByIdAndUpdate(req.params.id, updateData, { new: true });
        if (!updated) return res.status(404).json({ error: "Employee not found" });

        res.json({ message: "Employee updated successfully", employee: updated });
    } catch (err) {
        console.error("UPDATE EMPLOYEE ERROR:", err);
        if (err.code === 11000)
            return res.status(400).json({ error: "Duplicate value exists", details: err.keyValue });
        res.status(400).json({ error: "Failed to update employee", message: err.message });
    }
});

/* -------------------------------------------------------
   DELETE EMPLOYEE
--------------------------------------------------------*/
router.delete("/:id", auth, checkEmployer, async(req, res) => {
    try {
        const removed = await Employee.findByIdAndDelete(req.params.id);
        if (!removed) return res.status(404).json({ error: "Employee not found" });

        res.json({ message: "Employee deleted successfully" });
    } catch (err) {
        console.error("DELETE EMPLOYEE ERROR:", err);
        res.status(400).json({ error: "Failed to delete employee" });
    }
});

/* -------------------------------------------------------
   TOGGLE ACTIVE/INACTIVE
--------------------------------------------------------*/
router.post("/toggle-status/:id", auth, checkEmployer, async(req, res) => {
    try {
        const employee = await Employee.findById(req.params.id);
        if (!employee) return res.status(404).json({ error: "Employee not found" });

        employee.is_active = !employee.is_active;
        await employee.save();

        res.json({ message: "Status updated", employee });
    } catch (err) {
        console.error("TOGGLE STATUS ERROR:", err);
        res.status(400).json({ error: "Failed to toggle status", message: err.message });
    }
});
/* -------------------------------------------------------
   TOGGLE BEST EMPLOYEE (Frontend Compatible)
   Route: POST /employees/toggle-best/:id
--------------------------------------------------------*/
router.post("/toggle-best/:id", auth, checkEmployer, async(req, res) => {
    try {
        const { id } = req.params;

        const employee = await Employee.findById(id);
        if (!employee) {
            return res.status(404).json({ error: "Employee not found" });
        }

        // If marking as BEST
        if (!employee.best_employee) {
            // Remove best flag from all others (only one best)
            await Employee.updateMany({ best_employee: true }, { $set: { best_employee: false } });
        }

        employee.best_employee = !employee.best_employee;
        await employee.save();

        res.json({
            message: "Best employee status updated",
            employee
        });

    } catch (error) {
        console.error("TOGGLE BEST ERROR:", error);
        res.status(500).json({ error: "Failed to toggle best employee" });
    }
});

/* -------------------------------------------------------
   GET BEST EMPLOYEE
   Route: GET /employees/best
--------------------------------------------------------*/
router.get("/best", auth, checkEmployer, async(req, res) => {
    try {
        const bestEmployee = await Employee.findOne({ best_employee: true });

        res.json({
            bestEmployee: bestEmployee || null
        });

    } catch (err) {
        console.error("GET BEST EMPLOYEE ERROR:", err);
        res.status(500).json({ error: "Failed to fetch best employee" });
    }
});


export default router;