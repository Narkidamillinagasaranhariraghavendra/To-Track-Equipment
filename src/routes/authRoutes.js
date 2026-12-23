const express = require("express");
const { asyncHandler } = require("../middleware/asyncHandler");

function createAuthRoutes(authController, requireAuth, optionalAuth) {
  const router = express.Router();
  router.get("/me", optionalAuth, authController.me);
  router.post("/register", asyncHandler(authController.register));
  router.post("/login", asyncHandler(authController.login));
  router.post("/logout", requireAuth, asyncHandler(authController.logout));
  return router;
}

module.exports = { createAuthRoutes };
