// import "reflect-metadata";
// import _ from "lodash";
// import Logger from "./logger";
// const redis = require("redis");

// const RedisClient = redis.createClient({
//   host: process.env.REDIS_HOST,
//   port: _.toNumber(process.env.REDIS_PORT),
//   // password: process.env.REDIS_PASSWORD,
// });

// RedisClient.connect();
// RedisClient.on("connect", () => Logger.info("💣 Redis connected!")).on(
//   "error",
//   (error) => Logger.error(`ERROR CONNECTING WITH REDIS => `, error)
// );
// export const redisClient = RedisClient;
