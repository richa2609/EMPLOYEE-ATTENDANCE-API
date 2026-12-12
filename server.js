require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const Faculty = require("./models/Faculty");
const Attendance = require("./models/Attendance");
const auth = require("./middleware/auth");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));

function startOfDay(value = new Date()) {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function endOfDay(value = new Date()) {
  const date = new Date(value);
  date.setUTCHours(23, 59, 59, 999);
  return date;
}

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date
    : null;
}

app.get("/", (req, res) => {
  res.json({
    message: "Employee Attendance API is running",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body || {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (typeof name !== "string" || name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || typeof password !== "string") {
    return res.status(400).json({ message: "Enter a name, valid email address and password." });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters." });
  }

  const faculty = await Faculty.create({ name: name.trim(), email: normalizedEmail, password });
  res.status(201).json({
    message: "Faculty registered successfully.",
    faculty: { id: faculty._id, name: faculty.name, email: faculty.email },
  });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!normalizedEmail || typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  const faculty = await Faculty.findOne({ email: normalizedEmail }).select("+password");
  if (!faculty || !(await faculty.comparePassword(password))) {
    return res.status(401).json({ message: "Invalid email or password." });
  }

  const token = jwt.sign(
    { id: faculty._id.toString(), email: faculty.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" },
  );
  res.json({
    message: "Login successful.",
    token,
    faculty: { id: faculty._id, name: faculty.name, email: faculty.email },
  });
});

app.post("/api/attendance", auth, async (req, res) => {
  const { employeeId, employeeName, status = "Present", date } = req.body || {};
  if (typeof employeeId !== "string" || !employeeId.trim() || typeof employeeName !== "string" || !employeeName.trim()) {
    return res.status(400).json({ message: "Employee ID and employee name are required." });
  }
  if (!["Present", "Absent", "Leave"].includes(status)) {
    return res.status(400).json({ message: "Status must be Present, Absent, or Leave." });
  }

  const attendanceDate = date ? parseDate(date) : startOfDay();
  if (!attendanceDate) {
    return res.status(400).json({ message: "Date must be a real calendar date in YYYY-MM-DD format." });
  }

  const record = await Attendance.findOneAndUpdate(
    { employeeId: employeeId.trim(), date: startOfDay(attendanceDate) },
    {
      employeeId: employeeId.trim(),
      employeeName: employeeName.trim(),
      status,
      date: startOfDay(attendanceDate),
      markedBy: req.faculty._id,
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.json({ message: "Attendance marked successfully.", attendance: record });
});

app.get("/api/attendance/today", auth, async (req, res) => {
  const today = startOfDay();
  const records = await Attendance.find({ date: { $gte: today, $lte: endOfDay(today) } })
    .populate("markedBy", "name email")
    .sort({ employeeName: 1 });
  res.json({ date: today.toISOString().slice(0, 10), count: records.length, records });
});

app.get("/api/attendance", auth, async (req, res) => {
  const { date, employeeId } = req.query;
  const query = {};
  if (date !== undefined) {
    const parsedDate = parseDate(date);
    if (!parsedDate) {
      return res.status(400).json({ message: "Date must be a real calendar date in YYYY-MM-DD format." });
    }
    query.date = { $gte: startOfDay(parsedDate), $lte: endOfDay(parsedDate) };
  }
  if (employeeId !== undefined) {
    if (typeof employeeId !== "string" || !employeeId.trim()) {
      return res.status(400).json({ message: "Employee ID cannot be empty." });
    }
    query.employeeId = employeeId.trim();
  }

  const records = await Attendance.find(query)
    .populate("markedBy", "name email")
    .sort({ date: -1, createdAt: -1 });
  res.json({ count: records.length, records });
});

app.use((req, res) => res.status(404).json({ message: "Route not found." }));
app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") return res.status(400).json({ message: "Request body must be valid JSON." });
  if (error.type === "entity.too.large") return res.status(413).json({ message: "Request body is too large." });
  if (error.code === 11000) return res.status(409).json({ message: "This faculty email or employee/date attendance record already exists." });
  if (error.name === "ValidationError" || error.name === "CastError") return res.status(400).json({ message: error.message });
  console.error(error);
  res.status(500).json({ message: "Internal server error." });
});

async function startServer() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required. Add it to the project .env file.");
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || /^(change|replace|generate)/i.test(process.env.JWT_SECRET)) {
    throw new Error("JWT_SECRET must be a private random value with at least 32 characters.");
  }
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([Faculty.init(), Attendance.init()]);
  console.log("MongoDB connected.");
  const port = Number(process.env.PORT) || 5000;
  const server = app.listen(port, () => console.log(`Server running at http://localhost:${port}`));
  return server;
}

if (require.main === module) {
  startServer().then((server) => {
    const shutdown = () => server.close(() => mongoose.disconnect().finally(() => process.exit(0)));
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  }).catch((error) => {
    console.error(`API startup failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { app, startServer, parseDate };
