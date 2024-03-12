import { Application } from "express";
import expressLoader from "./express";
import Logger from "./logger";
import { AppDataSource } from "./dataSource";
import storeViewsInDb from "../cron_jobs/storeViewsInDb";
import cron from "node-cron";
import fetchMessages from "../cron_jobs/fetchStoredRedisCacheMessages";
// import sendNewLeadMessages from "../cron_jobs/sendNewLeadMessage";

export default async ({ app }: { app: Application }) => {
  Logger.info(`The current environment is in ${process.env.NODE_ENV} mode`);

  /**
   * Initializing TypeORM Connection
   */
  await AppDataSource.initialize()
    .then(() => {
      Logger.info("✌️ DB loaded and connected!");
    })
    .catch((err) => {
      Logger.error("ERROR CONNECTING WITH DB => ", err);
      process.exit(0);
    });
  /**
   * Express App loading
   */
  expressLoader({ app });
  Logger.info("✌️ Express loaded");

  /**
   * ----------------
   * CRON JOBS ------
   * ----------------
   */

  fetchMessages();
  Logger.info("💬 Fetching Messages!");

  // updateCacheDataInRedis();
  if (process.env.NODE_ENV === "production")
    cron.schedule("0 0 * * *", () => {
      storeViewsInDb();
      Logger.info("📑 Adding views to DB!");
    });

  // cron.schedule("*/5 * * * *", () => {
  //   // Execute a cron job every 5 minutes
  //   Logger.info("[CRONJOB] Fetch Messages from SQS");
  //   fetchMessages();
  // });
};
