import { Application } from "express";
import expressLoader from "./express";
import Logger from "./logger";
import { AppDataSource } from "./dataSource";
// import cron from "node-cron";
// import updateAnswerViews from "../utils/scripts/updateAnswerViews";
// import updateBlogViews from "../utils/scripts/updateBlogViews";
// import updateDoctorViewsFirstHalf from "../utils/scripts/updateDoctorViewsFirstHalf";
// import updateFacilityViewsFirstHalf from "../utils/scripts/updateFacilityViewsFirstHalf";
// import updateDoctorViews from "../utils/scripts/updateDoctorViews";
// import updateFacilityViews from "../utils/scripts/updateFacilityViews";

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
  // if (process.env.NODE_ENV === "production")
  //   cron.schedule("0 0 1 * *", () => {
  //     // Execute a cron job every 1 month
  //     Logger.info("Updating views table");
  //     updateAnswerViews();
  //     setTimeout(() => {
  //       updateBlogViews();
  //     }, 60 * 1000 * 60);
  //     setTimeout(() => {
  //       updateDoctorViewsFirstHalf();
  //     }, 60 * 1000 * 60);
  //     setTimeout(() => {
  //       updateDoctorViews();
  //     }, 60 * 1000 * 60);
  //     setTimeout(() => {
  //       updateFacilityViewsFirstHalf();
  //     }, 60 * 1000 * 60);
  //     setTimeout(() => {
  //       updateFacilityViews();
  //     }, 60 * 1000 * 60);
  //   });
};
