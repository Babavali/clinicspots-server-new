import { Knex } from "knex";
import * as dotenv from "dotenv";

dotenv.config();

const freeKnexConnection: Knex = require("knex")({
  client: "mysql",
  connection: {
    host: process.env.MYSQL_FREE_HOST,
    port: Number(process.env.MYSQL_PORT),
    user: process.env.MYSQL_FREE_USERNAME,
    password: process.env.MYSQL_FREE_PASSWORD,
    database: process.env.MYSQL_FREE_DATABASE,
  },
});

export = freeKnexConnection;
