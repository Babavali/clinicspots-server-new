import _ from "lodash";
import { FilteringObj } from "./type";

export async function attchFilteringObjToRedisKey(
  redisKey: string,
  filteringObj: FilteringObj
) {
  if (filteringObj) {
    const filteringObjKeys = Object.keys(filteringObj);
    filteringObjKeys.forEach((key) => {
      if (key)
        redisKey += `:${key.toUpperCase()}#${_.startCase(
          filteringObj[key]?.toLowerCase()
        )}`;
    });
  }
  return redisKey;
}
