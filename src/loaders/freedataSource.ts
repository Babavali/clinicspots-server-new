import "reflect-metadata";
import _ from "lodash";
import { DataSource } from "typeorm";
import dotenv from "dotenv";
dotenv.config();

const rootDir = process.env.NODE_ENV === "development" ? "src" : "build";

export const FreeAppDataSource = new DataSource({
  type: "mysql",
  host: process.env.MYSQL_FREE_HOST,
  port: _.toNumber(process.env.MYSQL_PORT),
  username: process.env.MYSQL_FREE_USERNAME,
  password: process.env.MYSQL_FREE_PASSWORD,
  database: process.env.MYSQL_FREE_DATABASE,
  synchronize: false,
  logging: false,
  entities: [`${rootDir}/entity/**/*.{js,ts}`],
  subscribers: [],
});
