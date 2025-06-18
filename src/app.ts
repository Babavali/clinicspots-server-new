import "reflect-metadata";
import config from "./config";
import express from "express";
import loader from "./loaders";
import Logger from "./loaders/logger";

async function startServer() {
  try {
    const app = express();

    // if (process.env.NODE_ENV === "production")
    //   app.use(
    //     treblle({
    //       apiKey: process.env.TREBLLE_API_KEY,
    //       projectId: process.env.TREBLLE_PROJECT_ID,
    //       additionalFieldsToMask: [],
    //     })
    //   );

    await loader({ app });

    app.listen(config.port, '::', () => {
      Logger.info(`🛡️ Server listening on port: ${config.port}`);
    }).on("error", (err) => {
      Logger.error("Server Error: ", err);
      process.exit(1);
    });
  } catch (error) {
    Logger.error("Failed to start server: ", error);
    process.exit(1);
  }
}

// Catch unhandled promise rejections
process.on('unhandledRejection', (error: any) => {
  Logger.error('Unhandled Rejection: ', error);
});

startServer();
