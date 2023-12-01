import { FILTERING_OBJECT } from "./enums/filteringObj.enum";
import { FilteringObj } from "./type";

export default function attachFilter(queryParams: FilteringObj) {
  return {
    [FILTERING_OBJECT.GENDER]: queryParams?.gender as string,
    [FILTERING_OBJECT.EXPERIENCE]: queryParams?.experience as string,
    [FILTERING_OBJECT.REVIEW_COUNT]: queryParams?.review_count as string,
  };
}
