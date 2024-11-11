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
    [FILTERING_OBJECT.LEAD_DATE_FROM]: queryParams?.lead_date_from as string,
    [FILTERING_OBJECT.LEAD_DATE_TO]: queryParams?.lead_date_to as string,
    [FILTERING_OBJECT.START_DATE]: queryParams?.start_date as string,
    [FILTERING_OBJECT.NAME]: queryParams?.name as string,
    [FILTERING_OBJECT.PHONE]: queryParams?.phone as string,
    [FILTERING_OBJECT.SPECIALIZATION]: queryParams?.specialization as string,
    [FILTERING_OBJECT.CITY_ID]: queryParams?.city_id as number,
    [FILTERING_OBJECT.SPECIALIZATION_ID]:
      queryParams?.specialization_id as number,
    [FILTERING_OBJECT.AREA_ID]: queryParams?.area_id as number,
    [FILTERING_OBJECT.FACILITY_IDS]: queryParams?.facility_ids as string,
    [FILTERING_OBJECT.SERVICE_IDS]: queryParams?.service_ids as number,
    [FILTERING_OBJECT.COUNTRY_IDS]: queryParams?.country_ids as number,
    [FILTERING_OBJECT.CITY_IDS]: queryParams?.city_ids as number,
    [FILTERING_OBJECT.SPECIALIZATION_IDS]:
      queryParams?.specialization_ids as number,
    [FILTERING_OBJECT.AREA_IDS]: queryParams?.area_ids as number,
    [FILTERING_OBJECT.PRODUCT_PAGES]: queryParams?.product_pages as string,
  };
}
