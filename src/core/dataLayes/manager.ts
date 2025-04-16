import { AppDataSource } from "../../loaders/dataSource";
import Logger from "../../loaders/logger";

export const getQueryManager = async () => {
  if (!AppDataSource.isInitialized) {
    try {
      await AppDataSource.initialize();
      Logger.info("✌️ DB loaded and connected!");
    } catch (err) {
      Logger.error("ERROR CONNECTING WITH DB => ", err);
      throw err;
    }
  }
  return AppDataSource.manager;
};

export const dataSource = AppDataSource;
