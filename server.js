require("dotenv").config();

const { createApplication } = require("./src/app");

async function startServer() {
  const { server, db } = await createApplication();
  const port = Number(process.env.PORT) || 3000;
  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use. Stop the other app instance or set PORT to another port.`);
    } else {
      console.error("Unable to start the HTTP server:", error.message);
    }
    if (db) db.close().catch((closeError) => console.error("Unable to close MongoDB connection:", closeError.message));
    process.exitCode = 1;
  });
  server.listen(port, () => {
    console.log(`Equipment Tracker is running at http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Unable to start Equipment Tracker:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { createApplication };
