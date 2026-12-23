const express = require("express");
const { asyncHandler } = require("../middleware/asyncHandler");

function createEquipmentRoutes(equipmentController, requireAuth) {
  const router = express.Router();
  router.get("/", requireAuth, asyncHandler(equipmentController.list));
  router.post("/", requireAuth, asyncHandler(equipmentController.create));
  router.put("/:id", requireAuth, asyncHandler(equipmentController.update));
  router.delete("/:id", requireAuth, asyncHandler(equipmentController.delete));
  return router;
}

module.exports = { createEquipmentRoutes };
