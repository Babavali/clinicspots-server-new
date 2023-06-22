const redis = require("redis");

// create and connect redis client to local instance.
let redisClient;

export const RedisClient = (async () => {
  redisClient = redis.createClient();

  redisClient.on("error", (error) => console.error(`Error : ${error}`));

  await redisClient.connect();
})();

// import "reflect-metadata";
// import _ from "lodash";
// import { DataSource } from "typeorm";

// const rootDir = process.env.NODE_ENV === "development" ? "src" : "build";

// export const AppDataSource = new DataSource({
//   type: "redis",
//   host: process.env.MYSQL_HOST,
//   port: _.toNumber(process.env.MYSQL_PORT),
//   username: process.env.MYSQL_USERNAME,
//   password: process.env.MYSQL_PASSWORD,
//   database: process.env.MYSQL_DATABASE,
//   synchronize: false,
//   logging: false,
//   entities: [`${rootDir}/entity/**/*.{js,ts}`],
//   migrations: [],
//   subscribers: [],
// });
