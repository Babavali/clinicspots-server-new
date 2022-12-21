import { container } from "../loaders/container";
import _, { lowerCase, toLower } from "lodash";
import { DoctorVisit } from "../entity/doctorVisit.entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import { setMetaData } from "./leadFromSource.service";
import cls from "../plugins/cls";
import { Specialization } from "../entity/specialization.entity";
import { SpecializationOwner } from "../entity/specializationOwner.entity";
import config from "../config";
import { Faq } from "../entity/faq.entity";
import { CategoryFaq } from "../entity/category.faq.entity";
import { Taggable } from "../entity/taggable.entity";
import { Tag } from "../entity/tag.entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
let pluralize = require("pluralize");
class FacilityService {
  protected facilityRepo = container.cradle.facitlityRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected page: any;
  protected facilities: any;

  //Profile Function:--------------------------------------------------

  async profile(facilitySlug: string) {
    this.page = await cls.get("page");
    const FacilityProfile = await this.facilityRepo.profile(facilitySlug);
    let facilityType = "";
    let countryName = "";
    let cityName = "";
    let citySlug: any = "";
    let facilityName = "";
    let areaName = "";

    let result = await Promise.all(
      FacilityProfile.map(async (facility) => {
        facilityType = facility.facility_type;
        countryName = facility.country_name;
        cityName = facility.city_name;
        citySlug = await this.slugRepo.getSlugOfCity(
          facility?.facility_city_id
        );
        facilityName = facility.facility_name;
        areaName = facility.area_name;
        return {
          id: facility?.facility_id,
          type: facility?.facility_type,
          name: facility?.facility_name,
          established_in: facility?.facility_established_in,
          website: facility?.facility_website,
          beds: facility?.facility_beds,
          ambulance: facility?.facility_ambulance,
          slug: facility?.slug_slug || null,
          calling_number: facility?.fphone_phones || null,
          emergency_number: facility?.facility_emergency_number,
          address_line: facility?.facility_address_line,
          additional_address_line: facility?.facility_additional_address_line,
          landmark: facility?.facility_landmark,
          full_address_line: await this.getFullAddressLine(
            facility?.facility_address_line,
            facility?.facility_additional_address_line,
            facility?.facility_landmark
          ),
          doctor_listing_url:
            facility?.facility_type &&
            facility?.slug_slug &&
            facility?.facility_status_id == 1
              ? "/" +
                lowerCase(facility?.facility_type) +
                "/" +
                facility?.slug_slug +
                "/doctors"
              : null,
          about: facility?.facility_about || null,
          surrounding: facility?.facility_surrounding || null,
          main_content: facility?.facility_main_content || null,
          url:
            facility?.facility_type &&
            facility?.slug_slug &&
            facility?.facility_status_id == 1
              ? "/" +
                lowerCase(facility?.facility_type) +
                "/" +
                facility?.slug_slug
              : null,
          // TODO It will get count from Repo
          // doctors_count: await this.getDoctorsCount(facility?.facility_id),
          logo: this.getLogo(facility?.media_name),
          facility_images: this.getFacilityImages(facility?.media_name),
          map_link: this.getMapLink(
            facility?.facility_latitude,
            facility?.facility_longitude
          ),
          // TODO (function "getOpenStatus" logic half completed)
          open_status: await this.getOpenStatus(facility?.facility_meta_data),
          "24x7": facility?.facility_meta_data?.["24x7"] ? true : false,
          // TODO
          open_hours: [],
          city: {
            name: facility?.city_name,
          },
          area: {
            name: facility?.area_name,
            nearby_localities:
              facility?.area_this.page.meta_data?.nearby_localities,
          },
          country: {
            name: facility?.country_name,
          },
          amenities: facility?.faminity_name
            ? {
                name: facility?.faminity_name,
                type: facility?.faminity_type,
              }
            : [],
          // specializations: await this.getSpecializationOfCategory(
          //   facility?.facility_id
          // ),
        };
      })
    );
    let breadcrumbs = this.getBreadcrumbsOfProfile(
      facilityType,
      countryName,
      cityName,
      citySlug.slug,
      facilityName,
      facilitySlug
    );
    let title = this.getFacilityProfileTitle(areaName, cityName, facilityName);
    let description = this.getFacilityDescription(
      areaName,
      facilityName,
      cityName
    );
    let facilityLeads = this.getFacilityLeadFromSource(cityName, facilitySlug);
    result = [...result, breadcrumbs, title, description, facilityLeads];
    return result;
  }

  getFacilityImages(mediaName: string) {
    return {
      url: getImageUrl(mediaName, "profile_image"),
    };
  }

  getFacilityLeadFromSource(cityName: string, slug: string) {
    return {
      source: cityName + "-" + slug || "",
      service: null,
      specialization: null,
    };
  }

  getFacilityDescription(
    facilityArea: string,
    facilityName: string,
    facilityCity: string
  ) {
    if (this.page?.description) {
      return this.page?.description;
    }
    if (facilityArea) {
      return `${facilityName}, ${facilityArea}, ${facilityCity}. Find doctors in ${facilityName}, send enquiry & get an online opinion from medical experts.`;
    } else {
      return `${facilityName}, ${facilityCity}. Find doctors in ${facilityName}, send enquiry & get an online opinion from medical experts.`;
    }
  }

  getFacilityProfileTitle(
    facilityArea: string,
    facilityCity: string,
    facilityName: string
  ) {
    if (this.page?.title) {
      return this.page.title;
    }
    if (facilityArea) {
      return `${facilityName} in ${facilityArea}, ${facilityCity} | ClinicSpots`;
    } else {
      return `${facilityName} in ${facilityCity} | ClinicSpots`;
    }
  }

  getBreadcrumbsOfProfile(
    facilityType: string,
    countryName: string,
    cityName: string,
    citySlug: string,
    facilityName: string,
    facilitySlug: string
  ) {
    let breadcrumbs = {
      Home: "/",
    };
    console.log(countryName);

    if (facilityType === "Clinic") {
      breadcrumbs["Clinic"] =
        countryName === "India"
          ? "/clinics"
          : "/clinics/" + toLower(countryName);
      cityName ? (breadcrumbs[cityName] = "/clinics/" + citySlug) : null;
      facilityName
        ? (breadcrumbs[facilityName] = "/clinic/" + facilitySlug)
        : null;
    } else {
      breadcrumbs["Hospital"] =
        countryName === "India"
          ? "/hospitals"
          : "/hospitals/" + toLower(countryName);
      cityName ? (breadcrumbs[cityName] = "/hospitals/" + citySlug) : null;
      facilityName
        ? (breadcrumbs[facilityName] = "/hospital/" + facilitySlug)
        : null;
    }
    return breadcrumbs;
  }

  async getSpecializationOfCategory(id: number) {
    const specialization = await getQueryManager()
      .createQueryBuilder(Specialization, "specialization")
      .where("specialization.id=specializationOwner.specialization_id")
      .select(["specialization.name"])
      .leftJoin(SpecializationOwner, "specializationOwner")
      .andWhere(
        "specializationOwner.specialization_owners_id=:id AND specializationOwner.specialization_owners_type='Facility'",
        { id }
      )
      .getRawMany();
    return specialization;
  }
  // async getCategoriesOfFacility(id) {}

  //Listing Function:--------------------------------------------------

  async listing({ pageType, category, city_state_country, area }) {
    this.page = await cls.get("page");

    this.facilities = await this.facilityRepo.listing({
      category,
      pageType,
      city_state_country,
      area,
    });

    let result = await Promise.all(
      this.facilities.map(async (facility) => {
        return {
          id: facility?.facility_id,
          type: facility?.facility_type,
          name: facility?.facility_name,
          established_in: facility?.facility_established_in,
          website: facility?.facility_website,
          beds: facility?.facility_beds,
          ambulance: facility?.facility_ambulance,
          slug: facility?.slug_slug || null,
          calling_number: facility?.fphone_phones || null,
          emergency_number: facility?.facility_emergency_number,
          address_line: facility?.facility_address_line,
          additional_address_line: facility?.facility_additional_address_line,
          landmark: facility?.facility_landmark,
          full_address_line: this.getFullAddressLine(
            facility?.facility_address_line,
            facility?.facility_additional_address_line,
            facility?.facility_landmark
          ),
          text_info: facility?.facility_about,
          url:
            facility?.facility_type &&
            facility?.slug_slug &&
            facility?.facility_status_id == 1
              ? "/" +
                lowerCase(facility?.facility_type) +
                "/" +
                facility?.slug_slug
              : null,
          doctors_count: this.getDoctorsCount(facility?.facility_id),
          logo: this.getLogo(facility?.media_name),
          map_link: this.getMapLink(
            facility?.facility_latitude,
            facility?.facility_longitude
          ),
          open_status: this.getOpenStatus(facility?.facility_meta_data),
          "24x7": facility?.facility_meta_data?.["24x7"] || false,
          // TODO (function logic half done)
          open_hours: [],
          city: {
            name: facility?.city_name,
          },
          area: {
            name: facility?.area_name,
            nearby_localities: facility?.area_metadata?.nearby_localities,
          },
          country: {
            name: facility?.country_name,
          },
          amenities: facility?.amenities,
        };
      })
    );
    let cityStateCountrySlug = this.getSlugOfLocation(
      pageType,
      city_state_country
    );
    let categorySlug = this.slugRepo.getSlugOfCategory(category?.category_id);
    let breadcrumbs = this.getBreadcrumbs(
      pageType,
      category,
      cityStateCountrySlug,
      categorySlug
    );
    let faqs = await this.getFaq(pageType, category, city_state_country);

    let leadFromSource = this.LeadFromSource(
      pageType,
      category,
      cityStateCountrySlug
    );
    let leadTemplates = await this.LeadTemplates();
    let bottomContent = this.bottomContent();
    let topContent = this.topContent();
    let pageHeading = this.pageHeading(category, cityStateCountrySlug);
    let description = this.description(category, cityStateCountrySlug);
    let title = this.title(category, cityStateCountrySlug, pageType);
    let contentSection = this.contentSection(pageType);
    let customLinks = this.customLinks();

    return {
      facilities: result,
      breadcrumbs,
      faqs,
      leadFromSource,
      bottomContent,
      topContent,
      pageHeading,
      description,
      title,
      contentSection,
      customLinks,
      leadTemplates,
      robots: this.robots(),
    };
  }

  customLinks() {
    let arr = {
      label: this.page.meta_data["side_links"]["label"] || "Relevant",
      links: {},
    };
    if (this.page.meta_data["side_links"]) {
      this.page.meta_data["side_links"]["links"].forEach((a) => {
        arr["links"][a.label] = a.link;
      });
    }
    return { custom_links: arr };
  }

  robots() {
    if (process.env.NODE_ENV !== "production") {
      return "nofollow, noindex";
    }
    if (this?.page?.meta_data?.robots) {
      return this.page.meta_data.robots;
    }
    if (this.facilities?.length >= 4) {
      return "follow, index";
    }
    return "nofollow, noindex";
  }

  async canonical_url(): Promise<string> {
    const frontendHost = config.app.frontend_host;
    const frontendPath = await cls.get("X-PUBLIC-URL");

    return this?.page?.canonical_url || `${frontendHost}${frontendPath}`;
  }
  //TODO
  contentSection(pageType: string) {
    let listingType = pageType;
    let arr = {
      heading: null,
      sections: [],
    };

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
      // arr["heading"] = 'More about ' + category?.category_name + ':';
      // arr['sections'] = $this->slugs[0]->sluggable
      // ->content_sections()
      // ->select('title', 'body')
      // ->get()
      // ->toArray();
    }

    return arr;
  }

  title(category, cityStateCountrySlug, pageType: string) {
    if (this.page.title) {
      return this.page.title;
    }

    let title = "";

    let category1 = _.capitalize(category?.category_name);
    let type = _.capitalize(category?.category_facility_listing_type);
    let location = _.capitalize(cityStateCountrySlug.slug);
    if (
      this.page.meta_data["top_content"] &&
      [
        "clinic_category_india_listing",
        "clinic_category_state_listing",
        "clinic_category_city_listing",
      ].includes(pageType)
    ) {
      title = "How much does " + category1 + " cost" + " in " + location + "?";
      title += "- Updated " + new Date().getFullYear() + " | ClinicSpots";
    } else {
      title = "10 Best ";
      title += category1 ? category1 + " " : "";
      title += type ? pluralize.plural(type) + " " : "Hospitals ";
      title += location ? "in " + location + " " : "";
      title += "- Updated " + new Date().getFullYear() + " | ClinicSpots";
    }
    return title;
  }

  description(category, cityStateCountrySlug) {
    if (this.page.description) {
      return this.page.description;
    }
    let category1 = _.capitalize(category?.category_name);
    let type = _.capitalize(category?.category_facility_listing_type);
    let location = _.capitalize(cityStateCountrySlug.slug);
    let description = "Well researched list of best ";
    description += category1 ? category1 + " " : "";
    description += type ? type + " " : "hospitals ";
    description +=
      (location ? "in " + location : "") +
      ", updated in " +
      new Date().getFullYear() +
      ". Get detailed information about each ";
    description +=
      (type ? type.toLowerCase() : "hospital") +
      " & the visiting doctors, book appointments, contact ";
    description +=
      (type ? type.toLowerCase() : "Hospital") + " & plan your visit.";

    return description;
  }

  pageHeading(category, cityStateCountrySlug) {
    if (this.page.meta_data["page_heading"]) {
      return this.page.meta_data["page_heading"];
    }

    const category1 = _.capitalize(category?.category_name);
    const type = _.capitalize(category?.category_facility_listing_type);
    const location = _.capitalize(cityStateCountrySlug.slug);

    let heading = "Best ";
    heading += category1 ? category1 + " " : "";
    heading += type ? pluralize.plural(type) + " " : "Hospitals ";
    heading += location ? "in " + location : "";

    return heading;
  }

  topContent() {
    return {
      content: this.page?.meta_data?.top_content || null,
      button_text: this.page?.meta_data?.top_content_button_text || null,
    };
  }

  bottomContent() {
    return {
      content: this.page?.meta_data?.bottom_content || null,
      button_text: this.page?.meta_data?.bottom_content_button_text || null,
    };
  }

  async getLocationBasedLinks() {}

  async getSlugOfLocation(pageType: string, cityStateCountry: number) {
    if (
      [
        "hospital_category_india_listing",
        "clinic_category_india_listing",
        "hospital_category_country_listing",
        "clinic_category_country_listing",
        "hospital_india",
        "clinic_india",
      ].includes(pageType)
    )
      return this.slugRepo.getSlugOfCountry(cityStateCountry);

    if (
      [
        "hospital_category_state_listing",
        "clinic_category_state_listing",
      ].includes(pageType)
    )
      return this.slugRepo.getSlugOfState(cityStateCountry);

    if (
      [
        "hospital_category_city_listing",
        "clinic_category_city_listing",
        "hospital_city_listing",
        "clinic_city_listing",
      ].includes(pageType)
    )
      // console.log("thissss");

      return this.slugRepo.getSlugOfCity(cityStateCountry);
  }

  async getFaq(pageType: string, category: any, cityStateCountry: number) {
    const Label = "Frequently Asked Questions";
    if (category?.category_id) {
      if (
        [
          "hospital_category_india_listing",
          "clinic_category_india_listing",
          "hospital_category_state_listing",
          "clinic_category_state_listing",
          "hospital_category_city_listing",
          "clinic_category_city_listing",
          "hospital_india",
          "clinic_india",
        ].includes(pageType)
      ) {
        let faq = getQueryManager()
          .createQueryBuilder(Faq, "faq")
          .select(["faq.question", "faq.answer"])
          .where("faq.id=catfaq.faq_id")
          .andWhere("faq.status_id = 1");
        if (
          [
            "hospital_category_india_listing",
            "clinic_category_india_listing",
            "hospital_category_state_listing",
            "clinic_category_state_listing",
          ].includes(pageType)
        ) {
          if (category?.category_id) {
            faq = faq
              .leftJoin(
                CategoryFaq,
                "catfaq",
                "catfaq.category_id = :categoryId",
                {
                  categoryId: category.category_id,
                }
              )

              .leftJoin(
                Taggable,
                "taggable",
                "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
              )
              .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
              .where("tag.owner_type != 'City'");
          }
        } else if (
          [
            "hospital_category_city_listing",
            "clinic_category_city_listing",
          ].includes(pageType)
        ) {
          if (category?.category_id) {
            faq = faq
              .innerJoin(
                CategoryFaq,
                "catfaq",
                "catfaq.category_id = :categoryId",
                {
                  categoryId: category.category_id,
                }
              )
              .leftJoin(
                Taggable,
                "taggable",
                "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
              )
              .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
              .where("tag.owner_type = 'City'")
              .andWhere("tag.owner_id != :cityId", {
                cityId: cityStateCountry,
              });
          }
        } else if (pageType === "hospital_india") {
          faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Hospitals In India'");
        } else if (pageType === "clinic_india") {
          faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Clinics In India'");
        }
        return { label: Label, data: await faq.limit(10).getRawMany() };
      } else return { label: Label, data: [] };
    } else return { label: Label, data: [] };
  }

  LeadFromSource(pageType: string, category: any, cityStateCountrySlug: any) {
    return setMetaData(pageType, category, cityStateCountrySlug);
  }

  async LeadTemplates() {
    let idsArr = this.page.meta_data["lead_forms"] || [];
    let result =
      idsArr && Object.values(idsArr).length > 0
        ? getQueryManager()
            .createQueryBuilder(LeadTemplate, "lead_template")
            .select(["lead_template.template_data", "lead_template.id"])
            .where("lead_template.id IN (:...idsArr)", {
              idsArr,
            })
            .getRawMany()
        : [];
    return {
      order: idsArr,
      data: await result,
    };
  }

  getLogo(mediaName: string) {
    return {
      url: getImageUrl(mediaName, "facility_profile_desktop"),
    };
  }

  getBreadcrumbs(pageType: string, category, cityStateCountry, categorySlug) {
    let listingType = pageType;
    let breadcrumbs = {};
    breadcrumbs["Home"] = "/";
    if (listingType === "hospital_india") {
      breadcrumbs["Hospitals"] = "/hospitals";
    }
    if (listingType === "clinic_india") {
      breadcrumbs["Clinics"] = "/clinics";
    }
    let categoryName = "";
    if (category?.category_name) {
      categoryName = _.toLower(category?.category_name);
    }
    categorySlug = _.toLower(categorySlug);
    if (["hospital_country_listing"].includes(listingType)) {
      breadcrumbs[
        _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${categorySlug?.["slug"]}`;
    }
    if (
      ["hospital_category_country_listing"].includes(listingType) &&
      _.capitalize(cityStateCountry.slug) === "Turkey"
    ) {
      breadcrumbs[
        "Hospitals in " + _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${cityStateCountry.slug}`;
      if (category?.category_parent_id && category?.category_name) {
        breadcrumbs[
          _.capitalize(categoryName)
        ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
      }
      breadcrumbs[
        _.capitalize(categoryName)
      ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
    }
    if (
      [
        "hospital_state_listing",
        "hospital_city_listing",
        "hospital_area_listing",
      ].includes(listingType)
    ) {
      breadcrumbs[
        "Hospitals in " + _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${cityStateCountry.slug}`;
      if (cityStateCountry && category?.category_name) {
        breadcrumbs[
          _.capitalize(cityStateCountry.slug)
        ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
      }
    }
    if (
      [
        "clinic_state_listing",
        "clinic_city_listing",
        "clinic_area_listing",
      ].includes(listingType)
    ) {
      breadcrumbs["Clinics"] = "/clinics";
      breadcrumbs[
        "Clinics in " + _.capitalize(cityStateCountry.slug)
      ] = `/clinics/${cityStateCountry.slug}`;
      if (cityStateCountry && category?.category_name) {
        breadcrumbs[
          _.capitalize(cityStateCountry.slug)
        ] = `/clinics/${categoryName}/${cityStateCountry.slug}`;
      }
    }
    if (listingType === "hospital_category_india_listing") {
      breadcrumbs["Hospitals"] = "/hospitals";
      if (category?.category_parent_id) {
        breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
      }
      breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
    }
    if (listingType === "clinic_category_india_listing") {
      let categoryModel = categoryName;
      breadcrumbs["Clinics"] = "/clinics";
      if (category?.category_parent_id) {
        breadcrumbs[
          _.capitalize(categoryModel)
        ] = `/clinics/${categoryName}/india`;
      }
      breadcrumbs[
        _.capitalize(categoryModel)
      ] = `/clinics/${categoryName}/india`;
    }
    if (
      [
        "hospital_category_state_listing",
        "hospital_category_city_listing",
      ].includes(listingType)
    ) {
      breadcrumbs["Hospitals"] = "/hospitals";
      breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
      breadcrumbs[
        _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
    }
    if (
      [
        "clinic_category_state_listing",
        "clinic_category_city_listing",
      ].includes(listingType)
    ) {
      breadcrumbs["Clinics"] = "/clinics";
      breadcrumbs[_.capitalize(categoryName)] = `/clinics/${categoryName}`;
      breadcrumbs[
        _.capitalize(cityStateCountry.slug)
      ] = `/clinics/${categoryName}/${cityStateCountry.slug}`;
    }
    return breadcrumbs;
  }

  async getOpenStatus(meta_data) {
    let todayDate = new Date();
    /** For sorting open hours in order */
    const Weekdays = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    let todayDay = Weekdays[todayDate.getDay()];
    let openHours = _.isEmpty(meta_data?.open_hours)
      ? null
      : meta_data?.open_hours;
    let _24x7 = meta_data?.["24x7"];
    if (!_24x7) {
      let sorted = {};
      if (openHours) {
        Weekdays.forEach((day: string) => {
          sorted[day] = openHours?.[day] || null;
        });
      }
      openHours = sorted;
      let openDays = Object.keys(openHours);
      /* CHECK IF OPENS TODAY */
      if (openDays.indexOf(todayDay) > -1) {
        let openingTimes: number[] = [];
        let closingTimes: number[] = [];

        for (let timeSlot in openHours[todayDay]) {
          openingTimes.push(parseInt(openHours[todayDay][timeSlot]?.open));
          closingTimes.push(parseInt(openHours[todayDay][timeSlot]?.close));
        }
        const CurrentTime = parseInt(
          todayDate
            .toLocaleString("en-US", {
              hour: "numeric",
              minute: "numeric",
              hour12: true,
            })
            .toLocaleLowerCase()
        );
        if (CurrentTime < Math.max(...closingTimes)) {
          let diffInNextOpenTime = 1440; // max value  =  no of minutes in 24hrs (i.e. 1440)
          let nextOpenTime;
          for (let index = 0; index < openingTimes.length; index++) {
            const openTime = openingTimes[index];
            if (
              openingTimes[index] <= CurrentTime &&
              CurrentTime < closingTimes[index]
            ) {
              // TODO (Find Difference)
              // let diffInMinutes = $current_time->diffInMinutes($closing_times[$i]);
              let diffInMinutes = 60;
              if (diffInMinutes < 60) {
                // less then 1hour before closing the facility
                return `Closes in ${diffInMinutes} ${
                  diffInMinutes > 1 ? "minutes" : "minute"
                }`;
              } else if (diffInMinutes < 120) {
                // less then 2 hours before closing the facility
                return `Open till `;
                // str_replace(':00', '', $closing_times[$i]->format('g:i a')); // using $open_hours to get beautified close time string.
              } else {
                return "Open Now";
              }
            } else {
              // data if the current time is not in any of the open slots
              if (openingTimes[index] > CurrentTime) {
                // TODO
                let diff = 0;
                // $_diff = $current_time->diffInMinutes($opening_times[$i]);
                if (diff < diffInNextOpenTime) {
                  diffInNextOpenTime = diff;
                  nextOpenTime = openingTimes[index];
                }
              }
            }
          }

          if (diffInNextOpenTime < 60) {
            // TODO
            // return 'Opens in ' .
            // $_diff_in_next_open_time .
            // ' ' .
            // ($_diff_in_next_open_time > 1 ? 'minutes' : 'minute');
          } else {
            // TODO
            // $_next_open_time = str_replace(':00', '', $_next_open_time->format('g:i a'));
            // return 'Opens at ' . $_next_open_time;
          }
          // If the current time matches a open time slot.
        } else {
          // TODO
          // return $this->nextAvailibilityStr($open_hours, $open_days);
        }
      } else {
        // TODO
        // return $this->nextAvailibilityStr($open_hours, $open_days);
      }
    } else {
      return "Open 24x7";
    }
  }

  async getIs24x7Available(meta_data) {
    return meta_data?.["24x7"] ? true : false;
  }

  getFullAddressLine(
    address_line: string,
    additional_address_line: string,
    landmark: string
  ) {
    let fullAddress = "";
    if (address_line) fullAddress = `${address_line}`;

    if (additional_address_line && fullAddress.length > 0)
      fullAddress = `${fullAddress}, ${additional_address_line}`;

    if (additional_address_line && fullAddress.length === 0)
      fullAddress = `${additional_address_line}`;

    if (landmark && fullAddress.length > 0)
      fullAddress = `${fullAddress}, ${landmark}`;

    if (landmark && fullAddress.length === 0) fullAddress = `${landmark}`;

    return fullAddress;
  }

  async getDoctorsCount(facility_id: number) {
    let doctor_count = await getQueryManager()
      .createQueryBuilder(DoctorVisit, "visits")
      .select(["visits.doctor_id"])
      .where("visits.facility_id=:id", { id: facility_id })
      .getRawMany();
    let count = Object.keys(doctor_count).length;
    return count;
  }

  getMapLink(latitude: number, longitude: number): string | null {
    if (latitude && longitude) {
      return (
        "https://www.google.com/maps?saddr=My+Location&daddr=" +
        latitude +
        "," +
        longitude
      );
    }
    return null;
  }

  locationBasedLinks(pageType) {
    let topCitiesIndia = {
      Mumbai: "mumbai",
      Delhi: "delhi",
      Bangalore: "bangalore",
      Chennai: "chennai",
      Hyderabad: "hyderabad",
      Pune: "pune",
      Ahmedabad: "ahmedabad",
      Kolkata: "kolkata",
    };

    let topCitiesTurkey = {
      Istanbul: "istanbul",
      Ankara: "ankara",
      Antalya: "antalya",
      Bursa: "bursa",
      Izmir: "izmir",
    };
    let side_links = {
      label: "Other searched cities",
      links: [],
    };

    let listingType = pageType;
  }
}
export default FacilityService;
