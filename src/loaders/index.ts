import { Application } from "express";
import expressLoader from "./express";
import Logger from "./logger";
import { initializeDatabase } from "../core/dataLayes/manager";
import storeViewsInDb from "../cron_jobs/storeViewsInDb";
import cron from "node-cron";
import updateCustomPagesCache from "../cron_jobs/updateCustomPagesCache";
import sendNewLeadMessages from "../cron_jobs/sendNewLeadMessage";
import { FreeAppDataSource } from "./freedataSource";
import { uploadSitemapToNuxtServer } from "../cron_jobs/uploadSitemapToNuxtServer";
import { sendAlloHealthLeads } from "../cron_jobs/sendAlloHealthLeads";

export default async ({ app }: { app: Application }) => {
  Logger.info(`The current environment is in ${process.env.NODE_ENV} mode`);

  /**
   * Initializing TypeORM Connection
   */
  await initializeDatabase()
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

  if (process.env.NODE_ENV === "production") {
    cron.schedule("*/2 * * * *", () => {
      //? Upload sitemap to Nuxt Server (executing every day at midnight)
      uploadSitemapToNuxtServer(
        "https://api.clinicspots.com/api/site/sitemap/xml/zip"
      );
      Logger.info("Sending Questions on Mail....................!");
    });

    cron.schedule("0 */2 * * *", () => {
      //? Send leads to doctors on whatsapp cron job (executing every 2 hours)
      sendNewLeadMessages();
      Logger.info("🥼 Sending Leads to Doctors!");
    });

    cron.schedule("*/2 * * * *", () => {
      //? Get updated custom pages and refresh the cache (executing every 2 minutes)
      updateCustomPagesCache();
      Logger.info("💬 Fetch Messages from Redis Queue.");
    });

    cron.schedule("0 0 * * *", () => {
      //? Store views and impressions in DB (executing every day at midnight)
      storeViewsInDb();
      Logger.info("📑 Adding views to DB!");
    });

    cron.schedule("59 11 * * *", () => {
      //? Send Allo Health Leads at 11:59 AM
      sendAlloHealthLeads();
      Logger.info("Sending Leads to Allo Health....................!");
    });
    // cron.schedule("0 */2 * * *", () => {
    //   //? Send leads to doctors on whatsapp cron job (executing every 2 hours)
    //   sendNewLeadMessages();
    //   Logger.info("🥼 Sending Leads to Doctors!");
    // });
    // // cron.schedule("0 0 */15 * *", () => {
    // //   //? Send newsletter to users
    // //   sendEmailNewsletter();
    // //   Logger.info("🥼 Sending Newsletter to Users!");
    // // });
    // // cron.schedule("0 0 */15 * *", () => {
    // //   //? Send Q&A newsletter to users
    // //   sendQANewsletter();
    // //   Logger.info("🥼 Sending Q&A Newsletter to Users!");
    // // });
    // cron.schedule("*/2 * * * *", () => {
    //   //? Get updated custom pages and refresh the cache (executing every 2 minutes)
    //   updateCustomPagesCache();
    //   Logger.info("💬 Fetch Messages from Redis Queue.");
    // });
    // cron.schedule("0 2 * * *", () => {
    //   //? Send Questions CSV to Priyanka Maam and Ayush at 2:00AM
    //   sendQuestionsOnMail();
    //   Logger.info("Sending Questions on Mail....................!");
    // });
    // cron.schedule("0 0 * * *", () => {
    //   //? Store views and impressions in DB (executing every day at midnight)
    //   storeViewsInDb();
    //   Logger.info("📑 Adding views to DB!");
    // });
    // cron.schedule("0 1 * * *", () => {
    //   //? Translating Blogs and Storing in DB (executing every day at 1am)
    //   translateBlogResponse();
    //   Logger.info("Translating Blogs!");
    // });
    // cron.schedule("0 2 * * *", () => {
    //   //? Translating Cost Page and Storing in DB (executing every day at 2am)
    //   translateCostPageResponse();
    //   Logger.info("Translating Cost Page!");
    // });
    // cron.schedule("0 3 * * *", () => {
    //   //? Translating Doctor Listing Page and Storing in DB (executing every day at 3am)
    //   translateDoctorListingResponse();
    //   Logger.info("Translating Doctor Listing Page!");
    // });
    // cron.schedule("0 4 * * *", () => {
    //   //? Translating Facility Listing Page and Storing in DB (executing every day at 4am)
    //   translateFacilityListingResponse();
    //   Logger.info("Translating Facility Listing Page!");
    // });
    // cron.schedule("0 5 * * *", () => {
    //   //? Translating Doctor Profile Page and Storing in DB (executing every day at 5am)
    //   translateDoctorProfileResponse();
    //   Logger.info("Translating Doctor Profile Page!");
    // });
    // cron.schedule("0 6 * * *", () => {
    //   //? Translating Facility Profile Page and Storing in DB (executing every day at 6am)
    //   translateFacilityProfileResponse();
    //   Logger.info("Translating Facility Profile Page!");
    // });
  }
};
