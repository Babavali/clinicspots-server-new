import _ from "lodash";
import { FilteringObj } from "./type";

export function attchFilteringObjToRedisKey(
  redisKey: string,
  filteringObj: FilteringObj
) {
  if (filteringObj) {
    const filteringObjKeys = Object.keys(filteringObj);
    filteringObjKeys.forEach((key) => {
      if (key)
        redisKey += filteringObj[key]
          ? `:${key.toUpperCase()}#${filteringObj[key]?.toUpperCase()}`
          : "";
    });
  }
  return redisKey;
}
