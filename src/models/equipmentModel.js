const mongoose = require("mongoose");

const STATUSES = ["Available", "In Use", "Maintenance"];

const equipmentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  type: { type: String, required: true, trim: true, maxlength: 60 },
  status: { type: String, required: true, enum: STATUSES }
}, {
  timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  versionKey: false,
  toJSON: {
    transform(document, result) {
      result.id = result._id.toString();
      delete result._id;
      return result;
    }
  }
});

class EquipmentModel {
  constructor(connection) {
    this.model = connection.model("Equipment", equipmentSchema);
  }

  initialize() {
    return this.model.init();
  }

  findAll() {
    return this.model.find().sort({ updated_at: -1, _id: -1 }).exec();
  }

  findById(id) {
    return this.model.findById(id).exec();
  }

  create(item) {
    return this.model.create(item);
  }

  update(id, item) {
    return this.model.findByIdAndUpdate(id, item, {
      new: true,
      runValidators: true
    }).exec();
  }

  async delete(id) {
    const result = await this.model.deleteOne({ _id: id }).exec();
    return result.deletedCount > 0;
  }
}

module.exports = { EquipmentModel, STATUSES };
