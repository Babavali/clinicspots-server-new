import { Application } from "express";
import expressLoader from "./express";
import Logger from "./logger";
import { AppDataSource } from "./dataSource";
import storeViewsInDb from "../cron_jobs/storeViewsInDb";
import cron from "node-cron";
import sendNewLeadMessages from "../cron_jobs/sendNewLeadMessage";
import updateCustomPagesCache from "../cron_jobs/updateCustomPagesCache";
import { sendQuestionsOnMail } from "../cron_jobs/sendQuestionsOnMail";
import { FreeAppDataSource } from "./freedataSource";
import { sendEmailNewsletter } from "../cron_jobs/sendEmailNewsletter";
import { sendQANewsletter } from "../cron_jobs/sendQANewsletter";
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

  await FreeAppDataSource.initialize()
    .then(() => {
      Logger.info("✌️ Free DB loaded and connected!");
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
  sendQANewsletter();

  if (process.env.NODE_ENV === "production") {
    cron.schedule("0 */2 * * *", () => {
      //? Send leads to doctors on whatsapp cron job (executing every 2 hours)
      sendNewLeadMessages();
      Logger.info("🥼 Sending Leads to Doctors!");
    });

    cron.schedule("0 0 */15 * *", () => {
      //? Send newsletter to users
      sendEmailNewsletter();
      Logger.info("🥼 Sending Newsletter to Users!");
    });

    cron.schedule("0 0 */15 * *", () => {
      //? Send Q&A newsletter to users
      sendQANewsletter();
      Logger.info("🥼 Sending Q&A Newsletter to Users!");
    });

    cron.schedule("*/2 * * * *", () => {
      //? Get updated custom pages and refresh the cache (executing every 2 minutes)
      updateCustomPagesCache();
      Logger.info("💬 Fetch Messages from Redis Queue.");
    });

    cron.schedule("0 2 * * *", () => {
      //? Send Questions CSV to Priyanka Maam and Ayush at 2:00AM
      sendQuestionsOnMail();
      Logger.info("Sending Questions on Mail....................!");
    });

    cron.schedule("0 0 * * *", () => {
      //? Store views and impressions in DB (executing every day at midnight)
      storeViewsInDb();
      Logger.info("📑 Adding views to DB!");
    });
  }
};
