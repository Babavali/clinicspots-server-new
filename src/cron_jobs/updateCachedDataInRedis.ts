// import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
// import _ from "lodash";
// import axios from "axios";
// import config from "../config";

// async function updateCacheDataInRedis(xPublicUrl: string) {
//   try {
//     await axios.get(
//       `${config.app.backend_host}/api/site/doctors${xPublicUrl}?is_new=1`,
//       {
//         headers: {
//           "X-PUBLIC-URL": xPublicUrl,
//         },
//       }
//     );
//   } catch (err: any) {
//     handleDbException(err);
//   }
// }

// export default updateCacheDataInRedis;

import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import _ from "lodash";
import { redisClient } from "../loaders/redis";
import axios from "axios";
import { getQueryManager } from "../core/dataLayes/manager";
import { Page } from "../entity";
import config from "../config";
// import EmailService from "../services/email.service";

async function updateCacheDataInRedis() {
  try {
    const redisKeys = await redisClient.keys(
      "CUSTOM_LISTING_STORE:X_PUBLIC_URL*"
    );

    redisKeys.push(...(await redisClient.keys("CUSTOM_LISTING_EDIT*")));

    for (const key of redisKeys) {
      const match = key.match(/X_PUBLIC_URL#(.+):ENTITY_TYPE#(.+)/) || [];
      const match1 = key.match(/PAGE_ID#(.+)/) || [];
      let xPublicUrl = match[1];
      if (match1.length > 0) {
        xPublicUrl = (
          await getQueryManager()
            .createQueryBuilder(Page, "page")
            .select("page.url")
            .where("id = :id", { id: match1[1] })
            .getRawOne()
        )?.page_url;
      }
      const entity =
        xPublicUrl.indexOf("hospitals") > -1 ||
        xPublicUrl.indexOf("clinics") > -1
          ? ""
          : "/doctors";

      if (match) {
        await axios.get(
          `${config.app.backend_host}/api/site${entity}${xPublicUrl}?is_new=1`,
          {
            headers: {
              "X-PUBLIC-URL": `https://www.clinicspots.com${xPublicUrl}`,
            },
          }
        );
      }
    }
  } catch (err: any) {
    handleDbException(err);
  }
}

export default updateCacheDataInRedis;
