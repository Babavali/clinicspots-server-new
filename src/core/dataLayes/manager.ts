import { AppDataSource } from "../../loaders/dataSource";
import Logger from "../../loaders/logger";

let isInitialized = false;

export const initializeDatabase = async () => {
  if (!isInitialized) {
    try {
      if (!AppDataSource.isInitialized) {
        await AppDataSource.initialize();
        Logger.info("✌️ DB loaded and connected!");
      }
      isInitialized = true;
    } catch (err) {
      Logger.error("ERROR CONNECTING WITH DB => ", err);
      throw err;
    }
  }
};

export const getQueryManager = () => {
  if (!isInitialized) {
    throw new Error("Database not initialized. Call initializeDatabase() first.");
  }
  return AppDataSource.manager;
};

export const dataSource = AppDataSource;
