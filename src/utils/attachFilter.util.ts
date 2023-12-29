import { FILTERING_OBJECT } from "./enums/filteringObj.enum";
import { FilteringObj } from "./type";

export default function attachFilter(queryParams: FilteringObj) {
  return {
    [FILTERING_OBJECT.GENDER]: queryParams?.gender as string,
    [FILTERING_OBJECT.EXPERIENCE]: queryParams?.experience as string,
    [FILTERING_OBJECT.RATING]: queryParams?.rating as string,
    [FILTERING_OBJECT.ANSWERS_COUNT]: queryParams?.answer_count as string,
    [FILTERING_OBJECT.SORT]: queryParams?.sort as string,
    [FILTERING_OBJECT.DATE]: queryParams?.date as string,
  };
}
