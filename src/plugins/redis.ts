import { redisClient } from "../loaders/redis";

async function get(key: string) {
  return redisClient.get(key);
}

async function set(key: string, value: any, options: { EX: number }) {
  return redisClient.set(key, value, options);
}
export default { get, set };
