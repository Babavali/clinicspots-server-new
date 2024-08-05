import logger from "../loaders/logger";
import { redisClient } from "../loaders/redis";
import { translateBlogs } from "../utils/scripts/translateBlogs";

async function translateBlogResponse() {
  try {
    const redisKeys = await redisClient.keys("TRANSLATION:X_PUBLIC_URL#*");
    for (const key of redisKeys) {
      const match = key.match(/X_PUBLIC_URL#(.*?):ENTITY_TYPE#(BLOG)/);
      if (match) {
        const url = await redisClient.get(key);
        if (url) {
          await translateBlogs(url);
        }
        await redisClient.del(key);
      }
    }
  } catch (err) {
    logger.error(`ERROR : ${err}`);
  }
}
export default translateBlogResponse;
