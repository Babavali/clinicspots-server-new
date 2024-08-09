import logger from "../loaders/logger";
import { redisClient } from "../loaders/redis";
import { translateDoctorListing } from "../utils/scripts/translateDoctorListing";

async function translateDoctorListingResponse() {
  try {
    const redisKeys = await redisClient.keys("TRANSLATION:X_PUBLIC_URL#*");
    for (const key of redisKeys) {
      const match = key.match(
        /X_PUBLIC_URL#(.*?):ENTITY_TYPE#(DOCTOR_LISTING)/
      );
      if (match) {
        const url = await redisClient.get(key);
        if (url) {
          await translateDoctorListing(url);
        }
        await redisClient.del(key);
      }
    }
  } catch (err) {
    logger.error(`ERROR : ${err}`);
  }
}

export default translateDoctorListingResponse;
