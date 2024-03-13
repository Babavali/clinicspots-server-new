import { Application } from "express";
import expressLoader from "./express";
import Logger from "./logger";
import { AppDataSource } from "./dataSource";
import storeViewsInDb from "../cron_jobs/storeViewsInDb";
import cron from "node-cron";
import sendNewLeadMessages from "../cron_jobs/sendNewLeadMessage";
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

  if (process.env.NODE_ENV === "production") {
    cron.schedule("0 */2 * * *", () => {
      sendNewLeadMessages();
      Logger.info("🥼 Sending Leads to Doctors!");
      cron.schedule("*/2 * * * *", () => {
        fetchMessages();
        Logger.info("💬 Fetch Messages from Redis Queue.");
      });

      cron.schedule("0 0 * * *", () => {
        storeViewsInDb();
        Logger.info("📑 Adding views to DB!");
      });
    });
  }
};
