const mongoose = require("mongoose");

async function connectDatabase(uri = process.env.MONGODB_URI) {
  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 10000
  });
  await connection.asPromise();
  return connection;
}

module.exports = { connectDatabase };
