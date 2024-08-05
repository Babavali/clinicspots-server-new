import logger from "../loaders/logger";
import { redisClient } from "../loaders/redis";
import { translateFacilityListing } from "../utils/scripts/translateFacilityListing";

async function translateFacilityListingResponse() {
  try {
    const redisKeys = await redisClient.keys("TRANSLATION:X_PUBLIC_URL#*");
    for (const key of redisKeys) {
      const match = key.match(
        /X_PUBLIC_URL#(.*?):ENTITY_TYPE#(FACILITY_LISTING)/
      );
      if (match) {
        const url = await redisClient.get(key);
        if (url) {
          await translateFacilityListing(url);
        }
        await redisClient.del(key);
      }
    }
  } catch (err) {
    logger.error(`ERROR : ${err}`);
  }
}

export default translateFacilityListingResponse;
