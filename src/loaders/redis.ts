import "reflect-metadata";
import _ from "lodash";
import Logger from "./logger";
import config from "../config";
import * as redis from "redis";

console.log(config.redis.host, "config.redis.host");

const RedisClient = redis.createClient({
  url: `redis://${config.redis.host}:${config.redis.port}`,
});

RedisClient.connect();
RedisClient.on("connect", () => Logger.info("💣 Redis connected!")).on(
  "error",
  (error: any) => Logger.error(`ERROR CONNECTING WITH REDIS => `, error)
);
export const redisClient = RedisClient;
