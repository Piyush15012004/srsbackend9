import mongoose from "mongoose";
import moment from "moment";

const AttendanceSchema = new mongoose.Schema({
    employeeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        required: true
    },

    date: {
        type: String,
        required: true,
        default: () => moment().format("YYYY-MM-DD"),
    },

    checkInTime: { type: Date, default: Date.now },
    checkOutTime: { type: Date },

    meterStart: { type: Number, required: true },
    meterEnd: { type: Number },

    // 🔥 MAKE IMAGES OPTIONAL
    selfieImage: { type: String, default: null },
    meterStartImage: { type: String, default: null },
    meterEndImage: { type: String, default: null },

    status: { type: String, default: "active" },
    is_completed: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.model("Attendance", AttendanceSchema);