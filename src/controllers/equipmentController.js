const { STATUSES } = require("../models/equipmentModel");

function validateEquipment(body) {
  body = body && typeof body === "object" ? body : {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const type = typeof body.type === "string" ? body.type.trim() : "";
  const status = body.status;
  if (!name || name.length > 100) {
    return { error: "Name is required and must be 100 characters or fewer." };
  }
  if (!type || type.length > 60) {
    return { error: "Type is required and must be 60 characters or fewer." };
  }
  if (!STATUSES.includes(status)) {
    return { error: `Status must be one of: ${STATUSES.join(", ")}.` };
  }
  return { value: { name, type, status } };
}

function parseId(value) {
  return /^[a-f\d]{24}$/i.test(value) ? value : null;
}

function createEquipmentController({ equipmentModel, io }) {
  return {
    async list(req, res) {
      res.json(await equipmentModel.findAll());
    },

    async create(req, res) {
      const result = validateEquipment(req.body);
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      const item = await equipmentModel.create(result.value);
      io.emit("equipment:changed", { action: "created", item });
      res.status(201).json(item);
    },

    async update(req, res) {
      const id = parseId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Equipment ID must be a valid MongoDB ObjectId." });
        return;
      }
      const result = validateEquipment(req.body);
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      const item = await equipmentModel.update(id, result.value);
      if (!item) {
        res.status(404).json({ error: "Equipment not found." });
        return;
      }
      io.emit("equipment:changed", { action: "updated", item });
      res.json(item);
    },

    async delete(req, res) {
      const id = parseId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Equipment ID must be a valid MongoDB ObjectId." });
        return;
      }
      if (!await equipmentModel.delete(id)) {
        res.status(404).json({ error: "Equipment not found." });
        return;
      }
      io.emit("equipment:changed", { action: "deleted", id });
      res.status(204).end();
    }
  };
}

module.exports = { createEquipmentController };
