import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import _ from "lodash";
import axios from "axios";
import config from "../config";
// import EmailService from "../services/email.service";

async function updateCacheDataInRedis(xPublicUrl: string) {
  try {
    // const redisKeys = await redisClient.keys(
    //   "CUSTOM_LISTING_STORE:X_PUBLIC_URL*"
    // );

    // redisKeys.push(...(await redisClient.keys("CUSTOM_LISTING_EDIT*")));

    // for (const key of redisKeys) {
    //   const match = key.match(/X_PUBLIC_URL#(.+):ENTITY_TYPE#(.+)/) || [];
    //   const match1 = key.match(/PAGE_ID#(.+)/) || [];
    //   let xPublicUrl = match[1];
    //   if (match1.length > 0) {
    //     xPublicUrl = (
    //       await getQueryManager()
    //         .createQueryBuilder(Page, "page")
    //         .select("page.url")
    //         .where("id = :id", { id: match1[1] })
    //         .getRawOne()
    //     )?.page_url;
    //   }
    const entity =
      xPublicUrl.indexOf("hospitals") > -1
        ? "/hospitals"
        : xPublicUrl.indexOf("clinics") > -1
        ? "/clinics"
        : "/doctors";

    //   if (match) {
    const publicUrl =
      entity === "/doctors"
        ? `https://www.clinicspots.com${xPublicUrl}`
        : `https://www.clinicspots.com${entity}${xPublicUrl}`;
    await axios.get(
      `${config.app.backend_host}/api/site${entity}${xPublicUrl}?is_new=1`,
      {
        headers: {
          "X-PUBLIC-URL": publicUrl,
        },
      }
    );
    //   }
    // }
  } catch (err: any) {
    handleDbException(err);
  }
}

export default updateCacheDataInRedis;
