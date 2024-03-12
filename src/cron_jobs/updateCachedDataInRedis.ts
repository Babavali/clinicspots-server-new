import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import _ from "lodash";
import axios from "axios";
import config from "../config";

async function updateCacheDataInRedis(xPublicUrl: string) {
  try {
    await axios.get(`${config.app.frontend_host}${xPublicUrl}?is_new=1`, {
      headers: {
        "X-PUBLIC-URL": `${config.app.frontend_host}${xPublicUrl}`,
      },
    });
  } catch (err: any) {
    handleDbException(err);
  }
}

export default updateCacheDataInRedis;
