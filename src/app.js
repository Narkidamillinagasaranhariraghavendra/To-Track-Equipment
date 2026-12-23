const path = require("node:path");
const http = require("node:http");
const express = require("express");
const { Server } = require("socket.io");
const { connectDatabase } = require("./config/database");
const { EquipmentModel } = require("./models/equipmentModel");
const { UserModel } = require("./models/userModel");
const { createAuthController } = require("./controllers/authController");
const { createEquipmentController } = require("./controllers/equipmentController");
const { createAuthMiddleware } = require("./middleware/requireAuth");
const { errorHandler } = require("./middleware/errorHandler");
const { createAuthRoutes } = require("./routes/authRoutes");
const { createEquipmentRoutes } = require("./routes/equipmentRoutes");

const AUTH_COOKIE = "equipment.token";

async function createApplication(options = {}) {
  let db = options.connection || null;
  let equipmentModel = options.equipmentModel || null;
  let userModel = options.userModel || null;

  if (!equipmentModel || !userModel) {
    db = db || await connectDatabase(options.mongoUri);
    equipmentModel = equipmentModel || new EquipmentModel(db);
    userModel = userModel || new UserModel(db);
  }
  const initialization = [];
  if (typeof equipmentModel.initialize === "function") initialization.push(equipmentModel.initialize());
  if (typeof userModel.initialize === "function") initialization.push(userModel.initialize());
  await Promise.all(initialization);

  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);
  const jwtSecret = options.jwtSecret || process.env.JWT_SECRET || process.env.SESSION_SECRET;
  if (!jwtSecret) throw new Error("JWT_SECRET must be configured to start the application.");
  const cookieSecure = options.cookieSecure === undefined
    ? process.env.COOKIE_SECURE === "true"
    : options.cookieSecure;
  const { requireAuth, optionalAuth, requireSocketAuth } = createAuthMiddleware({
    jwtSecret,
    cookieName: AUTH_COOKIE
  });
  const authController = createAuthController({
    userModel,
    jwtSecret,
    cookieName: AUTH_COOKIE,
    cookieSecure
  });
  const equipmentController = createEquipmentController({ equipmentModel, io });

  app.use(express.json({ limit: "10kb" }));
  app.use(express.static(path.join(__dirname, "..", "UI")));

  io.use(requireSocketAuth);

  app.use("/api/auth", createAuthRoutes(authController, requireAuth, optionalAuth));
  app.use("/api/equipment", createEquipmentRoutes(equipmentController, requireAuth));
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app.use(errorHandler);

  return { app, server, io, db };
}

module.exports = { createApplication };
