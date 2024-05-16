import { AppDataSource } from "../../loaders/dataSource";

export const getQueryManager = () => {
  return AppDataSource.manager;
};

export const dataSource = AppDataSource;
