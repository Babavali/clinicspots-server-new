import "reflect-metadata";
import _ from "lodash";
import { DataSource } from "typeorm";
import path from "path";

// Define the root directory based on environment
const rootDir = process.env.NODE_ENV === "development" ? "src" : "build";
const entitiesPath = path.join(process.cwd(), rootDir, "entity/**/*.{js,ts}");

// Create and export the DataSource
export const AppDataSource = new DataSource({
  type: "mysql",
  host: process.env.MYSQL_HOST,
  port: _.toNumber(process.env.MYSQL_PORT),
  username: process.env.MYSQL_USERNAME,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  synchronize: false,
  logging: true,
  entities: [entitiesPath],
  migrations: [],
  subscribers: [],
});