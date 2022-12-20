import { container } from "../loaders/container";
import _, { head, indexOf, lowerCase, times, toLower } from "lodash";
import { DoctorVisit } from "../entity/doctorVisit.entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import { time } from "console";
import { getFAQ } from "./faq.service";
import { getLeadTemplates, setMetaData } from "./leadFromSource.service";
import { getBreadcrumbs } from "./breadcrumbs.service";
import cls from "../plugins/cls";
import { Specialization } from "../entity/specialization.entity";
import { Categorizable } from "../entity/categorizable.entity";
import { SpecializationOwner } from "../entity/specializationOwner.entity";
let pluralize = require("pluralize");

class FacilityService {
  protected facilityRepo = container.cradle.facitlityRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected page: any;

  // protected getImageUrl = container.cradle.getImageUrl;
  // protected getFacilityListingData = container.cradle.getFacilityListingData;
  async profile(facilitySlug: string) {
    this.page = await cls.get("page");
    // console.log(facilitySlug);

    const FacilityProfile = await this.facilityRepo.profile(
      facilitySlug
      // facility,
    );
    // console.log(FacilityProfile.length);
    let facilityType = "";
    let countryName = "";
    let cityName = "";
    let citySlug: any = "";
    let facilityName = "";
    let areaName = "";
    // let facilitySlug = "";

    let result = await Promise.all(
      FacilityProfile.map(async (facility) => {
        // console.log(facility);
        facilityType = facility.facility_type;
        countryName = facility.country_name;
        cityName = facility.city_name;
        citySlug = await this.slugRepo.getSlugOfCity(
          facility?.facility_city_id
        );
        // console.log(citySlug);

        facilityName = facility.facility_name;
        areaName = facility.area_name;
        // facilitySlug = facility.slug_slug;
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
          doctors_count: await this.getDoctorsCount(facility?.facility_id),
          logo: this.getLogo(facility?.media_name),
          facility_images: this.getFacilityImages(facility?.media_name),
          map_link: this.getMapLink(
            facility?.facility_latitude,
            facility?.facility_longitude
          ),
          open_status: await this.getOpenStatus(facility?.facility_meta_data),
          "24x7": await this.getIs24x7Available(facility?.facility_meta_data),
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
          amenities: facility?.faminity_name
            ? {
                name: facility?.faminity_name,
                type: facility?.faminity_type,
              }
            : [],
          achievements: {
            name: facility?.achievements_name,
          },
          payment_method: facility?.payment_method_method,
          specializations: await this.getSpecializationOfCategory(
            facility?.facility_id
          ),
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
  //////////////////////////////////////////////////
  getFacilityImages(mediaName: string) {
    return {
      url: getImageUrl(mediaName, "profile_image"),
    };
  }
  /////////////////////////////////////////////////
  getFacilityLeadFromSource(cityName, slug) {
    let lead_form_source = {
      source: "",
      service: null,
      specialization: null,
    };

    lead_form_source["source"] = cityName + "-" + slug;

    return lead_form_source;
  }
  getFacilityDescription(facilityArea, facilityName, facilityCity) {
    if (this.page?.description) {
      return this.page?.description;
    }
    if (facilityArea) {
      return `${facilityName}, ${facilityArea}, ${facilityCity}. Find doctors in ${facilityName}, send enquiry & get an online opinion from medical experts.`;
    } else {
      return `${facilityName}, ${facilityCity}. Find doctors in ${facilityName}, send enquiry & get an online opinion from medical experts.`;
    }
  }
  getFacilityProfileTitle(facilityArea, facilityCity, facilityName) {
    // console.log(this.page);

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
    facilityType,
    countryName,
    cityName,
    citySlug,
    facilityName,
    facilitySlug
  ) {
    let breadcrumbs = {
      Home: "/",
    };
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
    // console.log(specialization);
    return specialization;
  }
  async getCategoriesOfFacility(id) {}

  async listing({ pageType, category, city_state_country, area }) {
    this.page = await cls.get("page");
    // console.log(this.page);

    const Facilities = await this.facilityRepo.listing({
      pageType,
      category,
      city_state_country,
      area,
    });
    // console.log(pageType, city_state_country, area);

    let result = await Promise.all(
      Facilities.map(async (facility) => {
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
          doctors_count: await this.getDoctorsCount(facility?.facility_id),
          logo: this.getLogo(facility?.media_name),
          map_link: this.getMapLink(
            facility?.facility_latitude,
            facility?.facility_longitude
          ),
          open_status: await this.getOpenStatus(facility?.facility_meta_data),
          "24x7": await this.getIs24x7Available(facility?.facility_meta_data),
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
          amenities: facility?.faminity_name
            ? {
                name: facility?.faminity_name,
                type: facility?.faminity_type,
              }
            : [],
        };
      })
    );
    let cityStateCountrySlug = await this.getSlugOfLocation(
      pageType,
      city_state_country
    );
    let categorySlug = await this.slugRepo.getSlugOfCategory(
      category?.category_id
    );
    let breadcrumbs = await this.getBreadcrumbs(
      pageType,
      category,
      cityStateCountrySlug,
      categorySlug
    );
    let faqs = await this.getFaq(
      pageType,
      category,
      city_state_country,
      categorySlug
    );

    let leadFromSource = await this.LeadFromSource(
      pageType,
      category,
      cityStateCountrySlug
    );
    let leadTemplates = await this.LeadTemplates(
      pageType,
      category,
      city_state_country,
      this.page
    );
    let bottomContent = this.bottomContent(this.page);
    let topContent = this.topContent(this.page);
    let pageHeading = this.pageHeading(
      this.page,
      category,
      cityStateCountrySlug
    );
    let description = this.description(
      this.page,
      category,
      cityStateCountrySlug
    );
    let title = this.title(this.page, category, cityStateCountrySlug, pageType);

    let contentSection = this.contentSection(pageType, category);
    let customLinks = this.customLinks(this.page, category);

    result = [
      ...result,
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
    ];
    // let arr = {};
    // let specializations = (
    // await this.categoryRepo.getCategorySpecializationIds(category.category_id)
    // ).forEach(
    // (a) =>
    //     async function () {
    //       arr[a] = await getQueryManager()
    //         .createQueryBuilder(Specialization, "specialization")
    //         .where("specialization.id=:a", { a })
    //         .getOne();
    //     }
    // );
    // console.log(arr);

    return result;
  }
  customLinks(page, category) {
    let metaData = page.meta_data;

    // let links:any[]=
    let arr = {
      label: metaData["side_links"]["label"] ?? "Relevant",
      links: {},
    };

    if (metaData["side_links"]) {
      metaData["side_links"]["links"].forEach((a) => {
        arr["links"][a.label] = a.link;
      });
    }
    // console.log(arr);

    return { custom_links: arr };
  }

  contentSection(pageType, category) {
    // let metaData = page.meta_data;
    let listingType = pageType;
    let arr = {
      heading: null,
      sections: [],
    };
    // console.log(category);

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

    return { content_sections: arr };
  }

  title(page, category, cityStateCountrySlug, pageType) {
    if (page.title) {
      return { title: page.title };
    }

    let title = "";
    let metaData = page.meta_data;
    let category1 = _.capitalize(category?.category_name);
    let type = _.capitalize(category?.category_facility_listing_type);
    let location = _.capitalize(cityStateCountrySlug.slug);
    // extract($this->metaData);
    if (
      metaData["top_content"] &&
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
    return { title: title };
  }
  description(page, category, cityStateCountrySlug) {
    if (page.description) {
      return { description: page.description };
    }

    // extract($this->metaData);
    let metaData = page.meta_data;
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

    return { description: description };
  }
  pageHeading(page, category, cityStateCountrySlug) {
    let metaData = page.meta_data;
    if (metaData["page_heading"] && metaData["page_heading"]) {
      return { page_heading: metaData["page_heading"] };
    }

    let category1 = _.capitalize(category?.category_name);
    let type = _.capitalize(category?.category_facility_listing_type);
    let location = _.capitalize(cityStateCountrySlug.slug);
    // extract($this->metaData);

    let heading = "Best ";
    heading += category1 ? category1 + " " : "";
    heading += type ? pluralize.plural(type) + " " : "Hospitals ";
    heading += location ? "in " + location : "";
    // console.log(heading);

    return { page_heading: heading };
  }
  topContent(page) {
    let metaData = page.meta_data;
    let topContent = {
      content: null,
      button_text: null,
    };
    topContent["content"] = metaData["top_content"] ?? null;
    topContent["button_text"] = metaData["top_content_button_text"] ?? null;

    return { top_content: topContent };
  }
  bottomContent(page) {
    let metaData = page.meta_data;
    let bottomContent = {
      content: null,
      button_text: null,
    };
    bottomContent["content"] = metaData["bottom_content"] ?? null;
    bottomContent["button_text"] =
      metaData["bottom_content_button_text"] ?? null;
    // console.log(bottomContent);

    return { bottom_content: bottomContent };
  }
  async getLocationBasedLinks() {}

  async getSlugOfLocation(pageType, cityStateCountry) {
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

  async getFaq(pageType, category, city_state_country, slugs) {
    return {
      faqs: await getFAQ(pageType, category, city_state_country, slugs),
    };
  }
  LeadFromSource(pageType, category, cityStateCountrySlug) {
    return {
      lead_from_source: setMetaData(pageType, category, cityStateCountrySlug),
    };
  }
  async LeadTemplates(pageType, category, cityStateCountrySlug, page) {
    return {
      lead_template: getLeadTemplates(
        pageType,
        category,
        cityStateCountrySlug,
        page
      ),
    };
  }
  getLogo(mediaName: string) {
    return {
      url: getImageUrl(mediaName, "facility_profile_desktop"),
    };
  }
  async getBreadcrumbs(pageType, category, city_state_country, categorySlug) {
    return {
      breadcrumbs: await getBreadcrumbs(
        pageType,
        category,
        city_state_country,
        categorySlug
      ),
    };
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
      // in sorted order.

      /* CHECK IF OPENS TODAY */
      if (openDays.indexOf(todayDay) > -1) {
        let openingTimes: number[] = [];
        let closingTimes: number[] = [];

        for (let timeSlot in openHours[todayDay]) {
          openingTimes.push(parseInt(openHours[todayDay][timeSlot]?.open));
          closingTimes.push(parseInt(openHours[todayDay][timeSlot]?.close));
        }
        // console.log(closingTimes);
        const CurrentTime = parseInt(
          todayDate
            .toLocaleString("en-US", {
              hour: "numeric",
              minute: "numeric",
              hour12: true,
            })
            .toLocaleLowerCase()
        );

        // console.log(
        // closingTimes,
        // Math.max(...closingTimes),
        // "Math.max(...closingTimes)"
        // );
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
    let _24x7 = meta_data?.["24x7"];
    if (_24x7) {
      return true;
    }
    return false;
  }
  async getFullAddressLine(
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

  // protected function categoryCityFacilities($category, $city, $facilityType)
  // {
  // $service_ids = $category->services->pluck('id')->toArray();
  // $specialization_ids = $category->specializations->pluck('id')->toArray();

  // $facility_count = Facility::where('status_id', 1)
  // ->where('type', $facilityType)
  // ->where('city_id', $city->id)
  // ->when(!empty($service_ids) && !empty($specialization_ids), function ($q) use (
  // $specialization_ids,
  // $service_ids
  // ) {
  // $q->where(function ($q) use ($specialization_ids, $service_ids) {
  // $q->whereHas('services', function ($query) use ($service_ids) {
  // $query->whereIn('services.id', $service_ids);
  // })->orWhereHas('specializations', function ($query) use ($specialization_ids) {
  // $query->whereIn('specializations.id', $specialization_ids);
  // });
  // });
  // })
  // ->when(!empty($service_ids) && empty($specialization_ids), function ($q) use ($service_ids) {
  // $q->whereHas('services', function ($query) use ($service_ids) {
  // $query->whereIn('services.id', $service_ids);
  // });
  // })
  // ->when(!empty($specialization_ids) && empty($service_ids), function ($q) use ($specialization_ids) {
  // $q->whereHas('specializations', function ($query) use ($specialization_ids) {
  // $query->whereIn('specializations.id', $specialization_ids);
  // });
  // })
  // ->count();

  // return $facility_count;
  // }

  // protected function categoryCountryFacilities($category, $facilityType, $countryId)
  // {
  // $service_ids = $category->services->pluck('id')->toArray();
  // $specialization_ids = $category->specializations->pluck('id')->toArray();

  // $facility_count = Facility::where('status_id', 1)
  // ->where('type', $facilityType)
  // ->where('country_id', $countryId)
  // ->when(!empty($service_ids) && !empty($specialization_ids), function ($q) use (
  // $specialization_ids,
  // $service_ids
  // ) {
  // $q->where(function ($q) use ($specialization_ids, $service_ids) {
  // $q->whereHas('services', function ($query) use ($service_ids) {
  // $query->whereIn('services.id', $service_ids);
  // })->orWhereHas('specializations', function ($query) use ($specialization_ids) {
  // $query->whereIn('specializations.id', $specialization_ids);
  // });
  // });
  // })
  // ->when(!empty($service_ids) && empty($specialization_ids), function ($q) use ($service_ids) {
  // $q->whereHas('services', function ($query) use ($service_ids) {
  // $query->whereIn('services.id', $service_ids);
  // });
  // })
  // ->when(!empty($specialization_ids) && empty($service_ids), function ($q) use ($specialization_ids) {
  // $q->whereHas('specializations', function ($query) use ($specialization_ids) {
  // $query->whereIn('specializations.id', $specialization_ids);
  // });
  // })
  // ->count();

  // return $facility_count;
  // }

  // protected function categoryStateFacilities($category, $state, $facilityType)
  // {
  // $service_ids = $category->services->pluck('id')->toArray();
  // $specialization_ids = $category->specializations->pluck('id')->toArray();

  // $facility_count = Facility::where('status_id', 1)
  // ->where('type', $facilityType)
  // ->whereHas('city', function ($query) use ($state) {
  // $query->where('state_id', $state->id);
  // })
  // ->when(!empty($service_ids) && !empty($specialization_ids), function ($q) use (
  // $specialization_ids,
  // $service_ids
  // ) {
  // $q->where(function ($q) use ($specialization_ids, $service_ids) {
  // $q->whereHas('services', function ($query) use ($service_ids) {
  // $query->whereIn('services.id', $service_ids);
  // })->orWhereHas('specializations', function ($query) use ($specialization_ids) {
  // $query->whereIn('specializations.id', $specialization_ids);
  // });
  // });
  // })
  // ->when(!empty($service_ids) && empty($specialization_ids), function ($q) use ($service_ids) {
  // $q->whereHas('services', function ($query) use ($service_ids) {
  // $query->whereIn('services.id', $service_ids);
  // });
  // })
  // ->when(!empty($specialization_ids) && empty($service_ids), function ($q) use ($specialization_ids) {
  // $q->whereHas('specializations', function ($query) use ($specialization_ids) {
  // $query->whereIn('specializations.id', $specialization_ids);
  // });
  // })
  // ->count();

  // return $facility_count;
  // }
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

    // if (['hospital_india', 'hospital_state_listing', 'hospital_city_listing'].includes(listingType)) {
    // for (let [key, value] of Object.entries(topCitiesIndia)) {

    // $city = City::select('id')
    // ->with('slug:sluggable_id,slug')
    // ->whereHas('slug', function ($q) use ($city_slug) {
    // $q->where('slug', $city_slug);
    // })
    // ->whereHas('facilities', function ($query) {
    // $query->where([
    // ['status_id', 1],
    // ['country_id', 101], // ID 101 belongs to India in `countries` table
    // ['type', 'Hospital'],
    // ]);
    // }, '>=', 4)
    // ->first();

    // if ($city) {
    // $side_links['links']["Hospitals in {$city_name}"] = "/hospitals/{$city->slug->slug}";
    // }
    // }
    // $side_links['label'] = 'Top Cities';
    // }

    // if (in_array($listingType, ['clinic_india', 'clinic_state_listing'])) {
    // foreach ($this->topCitiesIndia as $city_name => $city_slug) {
    // $city = City::select('id')
    // ->with('slug:sluggable_id,slug')
    // ->whereHas('slug', function ($q) use ($city_slug) {
    // $q->where('slug', $city_slug);
    // })
    // ->whereHas('facilities', function ($query) {
    // $query->where([
    // ['status_id', 1],
    // ['country_id', 101], // ID 101 belongs to India in `countries` table
    // ['type', 'Clinic'],
    // ]);
    // }, '>=', 4)
    // ->first();

    // if ($city) {
    // $side_links['links']["Clinics in {$city_name}"] = "/clinics/{$city_slug}";
    // }
    // }
    // $side_links['label'] = 'Top Cities';
    // }

    // if (in_array($listingType, ['category_india_listing', 'category_state_listing', 'category_city_listing'])) {
    // $categoryModel = $this->slugs[0]->sluggable;
    // $type = Str::plural($this->metaData['type']);
    // foreach ($this->topCitiesIndia as $city_name => $city_slug) {
    // $city = City::with('slug:sluggable_id,slug')->whereHas('slug', function ($q) use ($city_slug) {
    // $q->where('slug', $city_slug);
    // })->first();

    // if ($city) {
    // $facility_count = $this->categoryCityFacilities($categoryModel, $city, 'Hospital');
    // if ($facility_count >= 4) {
    // $side_links['links']["{$categoryModel->name} {$type} in {$city_name}"] = "/hospitals/{$this->slugs[0]->slug}/{$city->slug->slug}";
    // }
    // }
    // }
    // }

    // if (in_array($listingType, ['clinic_category_india_listing', 'clinic_category_state_listing', 'clinic_category_city_listing'])) {
    // $categoryModel = $this->slugs[0]->sluggable;
    // $type = Str::plural($this->metaData['type']);
    // foreach ($this->topCitiesIndia as $city_name => $city_slug) {
    // $city = City::with('slug:sluggable_id,slug')->whereHas('slug', function ($q) use ($city_slug) {
    // $q->where('slug', $city_slug);
    // })->first();

    // if ($city) {
    // $facility_count = $this->categoryCityFacilities($categoryModel, $city, 'Clinic');
    // if ($facility_count >= 4) {
    // $side_links['links']["{$categoryModel->name} {$type} in {$city_name}"] = "/clinics/{$this->slugs[0]->slug}/{$city->slug->slug}";
    // }
    // }
    // }
    // }

    // if (in_array($listingType, ['hospital_area_listing', 'clinic_area_listing'])) {
    // $area = $this->slugs[1]->sluggable;
    // if (isset($area->metadata['nearby_localities'])) {
    // $type = strpos(request()->path(), 'clinic') === false ? 'Hospital' : 'Clinic';
    // foreach ($area->metadata['nearby_localities'] as $locality) {
    // $area = Area::select('id')
    // ->whereHas('slug', function ($query) use ($locality) {
    // $query->where('slug', $locality['slug']);
    // })
    // ->whereHas('facilities', function ($query) use ($type) {
    // $query->where([['status_id', 1], ['type', $type]]);
    // }, '>=', 4)
    // ->first();

    // if ($area) {
    // $side_links['links']["{$type}s in {$locality['name']}"] =
    // '/' . strtolower($type) . "s/{$this->slugs[0]->slug}/{$locality['slug']}";
    // }
    // }
    // } else {
    // $type = strpos(request()->path(), 'clinic') === false ? 'Hospital' : 'Clinic';
    // $areas = Area::with('slug')
    // ->select('id', 'name', 'deleted_at')
    // ->where('city_id', $area->city_id)
    // ->where('id', '<>', $area->id)
    // ->withCount([
    // 'facilities' => function ($q) use ($type) {
    // $q->where('facilities.status_id', 1)->where('type', $type);
    // },
    // ])
    // ->having('facilities_count', '>=', 4)
    // ->orderBy('facilities_count', 'DESC')
    // ->limit(5)
    // ->get()
    // ->filter(function ($area, $key) {
    // return !empty($area->slug);
    // });

    // foreach ($areas as $locality) {
    // $side_links['links']["{$type}s in {$locality->name}"] =
    // '/' . strtolower($type) . "s/{$this->slugs[0]->slug}/{$locality->slug->slug}";
    // }
    // }
    // }

    // if (in_array($listingType, ['hospital_country_listing'])  && $this->slugs[0]->sluggable->name === 'Turkey') {
    // foreach ($this->topCitiesTurkey as $city_name => $city_slug) {
    // $side_links['links']["Hospitals in {$city_name}"] = "/hospitals/{$city_slug}";
    // }
    // $side_links['label'] = 'Top Cities';
    // }

    // if (in_array($listingType, ['category_country_listing']) && $this->slugs[1]->sluggable->name === 'Turkey') {
    // $categoryModel = $this->slugs[0]->sluggable;
    // $type = Str::plural($this->metaData['type']);
    // foreach ($this->topCitiesTurkey as $city_name => $city_slug) {
    // $side_links['links']["{$categoryModel->name} {$type} in {$city_name}"] = "/hospitals/{$this->slugs[0]->slug}/{$city_slug}";
    // }
    // }

    // $side_links = new SideLinkDTO($side_links);
    // return $side_links->toArray();
  }
}
export default FacilityService;
