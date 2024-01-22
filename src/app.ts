import "reflect-metadata";
import config from "./config";
import express from "express";
import loader from "./loaders";
import Logger from "./loaders/logger";
import treblle from "@treblle/express";
async function startServer() {
  const app = express();

  if (process.env.NODE_ENV === "production")
    app.use(
      treblle({
        apiKey: process.env.TREBLLE_API_KEY,
        projectId: process.env.TREBLLE_PROJECT_ID,
        additionalFieldsToMask: [],
      })
    );

  await loader({ app });
  app
    .listen(config.port, () => {
      Logger.info(`🛡️ Server listening on port: ${config.port}`);
    })
    .on("error", (err) => {
      if (err) {
        Logger.error("Error Occured: ", err);
        process.exit(1);
      }
    });
}

startServer();
