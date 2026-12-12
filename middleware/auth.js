const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Faculty = require("../models/Faculty");

module.exports = async function auth(req, res, next) {
  const authorization = req.headers.authorization;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Access denied. No token provided." });
  }

  let decoded;
  try {
    decoded = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid or expired token." });
  }
  if (!decoded || typeof decoded.id !== "string" || !mongoose.isValidObjectId(decoded.id)) {
    return res.status(401).json({ message: "Invalid token." });
  }

  try {
    const faculty = await Faculty.findById(decoded.id);
    if (!faculty) return res.status(401).json({ message: "Invalid token." });
    req.faculty = faculty;
    return next();
  } catch (error) {
    return next(error);
  }
};
