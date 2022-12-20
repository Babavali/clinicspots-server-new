import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { LeadTemplate } from "../entity/leadTemplate.entity";
let pluralize = require("pluralize");
function getLeadFromSource(metaData, listingType, categoryName) {
  //   console.log(categoryName, "startg");

  let lead_form_source = {
    source: "",
    service: null,
    specialization: null,
  };

  let category = _.capitalize(metaData.category);
  let type = _.capitalize(metaData.type);
  let location = _.capitalize(metaData.location);
  //   console.log(category, type, location);

  let lfs1 = category ? category + "-" : "";
  let lfs2 = type ? pluralize.plural(type) + "-" : "hospital-or-clinic-";
  let lfs3 = location ? "in-" + location : "";
  //   console.log(lfs1 + lfs2 + lfs3);
  let lfs = lfs1 + lfs2 + lfs3;

  lead_form_source["source"] = lfs;
  // console.log(lead_form_source);

  return lead_form_source;
  if (
    [
      "hospital_category_india_listing",
      "clinic_category_india_listing",
      "hospital_category_state_listing",
      "clinic_category_state_listing",
      "hospital_category_city_listing",
      "clinic_category_city_listing",
    ].includes(listingType)
  ) {
    //TODO
    let categoryModel = categoryName;
    // console.log(categoryModel, "model");

    // if (categoryModel.specializations.length >= 1) {
    //   lead_form_source["specialization"] = [
    //     {
    //       id: categoryModel.specializations[0].id,
    //       name: categoryModel.specializations[0].adjective,
    //     },
    //   ];
    // }
  }

  return lead_form_source || [];
}
export function setMetaData(listingType, categoryName, cityStateCountrySlug) {
  let category = "";
  let type = "";
  let location = "";
  if (
    [
      "hospital_category_india_listing",
      "clinic_category_india_listing",
      "hospital_category_state_listing",
      "clinic_category_state_listing",
      "hospital_category_city_listing",
      "clinic_category_city_listing",
    ].includes(listingType)
  ) {
    category = categoryName.category_name;
    let categoryType = categoryName.category_facility_listing_type;
    type = ["Hospital", "Clinic"].includes(categoryType)
      ? categoryType
      : "Center";
    location = cityStateCountrySlug
      ? _.capitalize(cityStateCountrySlug.slug)
      : "India";
  } else if (
    ["hospital_country_listing", "clinic_country_listing"].includes(listingType)
  ) {
    type = listingType.indexOf("Clinic") === -1 ? "Hospital" : "Clinic";
    location = cityStateCountrySlug
      ? _.capitalize(cityStateCountrySlug.slug)
      : "India";
  } else if (
    [
      "hospital_category_country_listing",
      "clinic_category_country_listing",
    ].includes(listingType)
  ) {
    type = listingType.indexOf("Clinic") === -1 ? "Hospital" : "Clinic";
    category = categoryName.category_name;
    location = cityStateCountrySlug
      ? _.capitalize(cityStateCountrySlug.slug)
      : "India";
  } else if (
    [
      "hospital_city_listing",
      "clinic_city_listing",
      "hospital_area_listing",
      "clinic_area_listing",
    ].includes(listingType)
  ) {
    type = listingType.indexOf("Clinic") === -1 ? "Hospital" : "Clinic";
    location =
      listingType.indexOf("area") !== -1
        ? _.capitalize(cityStateCountrySlug.slug) + ", "
        : "" + _.capitalize(cityStateCountrySlug.slug);
  } else if (listingType === "hospital_india") {
    type = "Hospital";
    location = "India";
  } else if (listingType === "clinic_india") {
    type = "Clinic";
    location = "India";
  } else if (listingType === "hospital_state_listing") {
    type = "Hospital";
    location = _.capitalize(cityStateCountrySlug.slug);
  }
  let metaData = {};
  metaData["category"] = category;
  metaData["type"] = type;
  metaData["location"] = location;
  //   console.log(metaData);

  return getLeadFromSource(metaData, listingType, categoryName);
  // $this->metaData = compact('category', 'type', 'location');
}
export async function getLeadTemplates(
  pageType,
  category,
  cityStateCountrySlug,
  page
) {
  let idsArr = page.meta_data["lead_forms"] ?? [];
  // console.log(Object.values(idsArr));

  //TODO
  // let result =
  //   idsArr && idsArr.length > 0
  //     ? getQueryManager()
  //         .createQueryBuilder(LeadTemplate, "lead_template")
  //         .select(["lead_template.template_data", "lead_template.id"])
  //         .where("lead_template.id IN :idsArr", {
  //           idsArr: idsArr,
  //         })
  //         .getRawMany()
  //     : [];
  // console.log(await result);
  // result = ["order" => $idsArr, "data" => $result];
  // return result;
}
