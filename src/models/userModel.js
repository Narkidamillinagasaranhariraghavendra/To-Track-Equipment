const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    minlength: 3,
    maxlength: 32,
    match: /^[a-zA-Z0-9._-]+$/
  },
  password_salt: { type: String, required: true, select: false },
  password_hash: { type: String, required: true, select: false }
}, {
  timestamps: { createdAt: "created_at", updatedAt: false },
  versionKey: false,
  toJSON: {
    transform(document, result) {
      delete result._id;
      delete result.password_salt;
      delete result.password_hash;
      return result;
    }
  }
});

class UserModel {
  constructor(connection) {
    this.model = connection.model("User", userSchema);
  }

  initialize() {
    return this.model.init();
  }

  findCredentialsByUsername(username) {
    return this.model.findOne({ username })
      .select("+password_salt +password_hash")
      .exec();
  }

  async create(userData) {
    try {
      return await this.model.create(userData);
    } catch (error) {
      if (error.code === 11000) return null;
      throw error;
    }
  }
}

module.exports = { UserModel };
