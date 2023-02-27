import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import {
  Doctor,
  DoctorEducation,
  DoctorVisit,
  Facility,
  Media,
  ServiceProvider,
  Slug,
  Specialization,
  SpecializationOwner,
} from "../entity";
import { container } from "../loaders/container";
import cls from "../plugins/cls";
import { Page } from "../entity/page.entity";
import DbException from "../exceptions/Db.exception";
import { getImageUrl } from "../services/image.service";
class FacilityRepository {
  protected facilities: any;
  protected category: any;
  protected page: any;
  protected facility: any;
  protected resultedFacilityIds: number[] = [];
  protected specializationOwnersIds: number[] = [];
  protected serviceProvidersIds: number[] = [];
  protected categoryRepo = container.cradle.categoryRepo;

  async addRating(facilityId: number, rating: number) {
    return await getQueryManager()
      .createQueryBuilder()
      .insert()
      .into("facility_ratings")
      .values({
        facility_id: facilityId,
        rating: rating,
      })
      .execute();
  }

  async getProfileForDoctorsListing(facilitySlug: string) {
    try {
      this.page = await cls.get("page");
      this.facility = getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select([
          "facility.id AS id",
          "facility.type AS type",
          "facility.name AS name",
          "facility.status_id AS status_id",
          "facility.beds AS beds",
          "facility.ambulance AS ambulance",
          "facility.city_id AS city_id",
          "facility.area_id AS area_id",
          "facility.emergency_number AS emergency_number",
          "facility.meta_data AS meta_data",
          "fphone.phone AS phone",
          "slug.slug AS slug",
          "city.name AS city_name",
          "JSON_OBJECT('name', area.name, 'meta_data', area.metadata) AS area",
          "JSON_ARRAYAGG(JSON_OBJECT('name', `media`.`name`, 'purpose', `media`.`purpose`)) AS media",
        ])
        .addSelect(
          "(select Count(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
          "doctors_count"
        )
        .innerJoin("slug.facility", "facility")
        .leftJoin(
          "facility.media",
          "media",
          "media.entity_id = facility.id AND media.entity_type = 'Facility'"
        )
        .leftJoin("facility.phones", "fphone")
        .leftJoin("facility.area", "area", "area.id = facility.area_id")
        .leftJoin("facility.city", "city", "city.id = facility.city_id")
        .where("slug.slug = :facilitySlug", { facilitySlug })
        .andWhere("facility.status_id = 1")
        .andWhere("slug.sluggable_type = 'Facility'");
      return this.facility.getRawOne();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorsOfProfile(facilityId: number, categoryObj, pageOptionsDto) {
    try {
      let doctors = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "dv")
        .select([
          "doctor.id AS id",
          "doctor.first_name AS first_name",
          "doctor.last_name AS last_name",
          "doctor.website AS url",
          "doctor.gender AS gender",
          "doctor.phone AS calling_number",
          "doctor.start_year AS start_year",
          "dv.fee AS fee",
          "dv.on_call AS on_call",
          "dv.visiting_hours AS visiting_hours",
          "slug.slug AS slug",
          "media.name AS media",
          "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
          "JSON_ARRAYAGG(docedu.course) AS educations",
        ])
        .innerJoin(Doctor, "doctor", "doctor.id = dv.doctor_id")
        .leftJoin(
          Media,
          "media",
          "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
        )
        .leftJoin("doctor.doctor_experience", "doctorExperience")

        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = doctor.id AND slug.sluggable_type ='Doctor'"
        )
        .leftJoin(DoctorEducation, "docedu", "doctor.id = docedu.doctor_id");
      if (categoryObj?.category_id) {
        const specializationIds =
          await this.categoryRepo.getCategorySpecializationIds(
            categoryObj?.slug?.sluggable_id
          );

        doctors = doctors
          .leftJoin(
            SpecializationOwner,
            "so",
            "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor' AND so.specialization_id IN (:...specializationIds)",
            { specializationIds }
          )
          .innerJoin(Specialization, "spec", "spec.id = so.specialization_id");
      }
      doctors = doctors.where("dv.facility_id = :facilityId", { facilityId });

      let result = await doctors
        .groupBy("doctor.id")
        .offset(pageOptionsDto?.skip)
        .limit(pageOptionsDto?.perPage)
        .getRawMany();

      result = result.map((obj) => {
        return {
          ..._.omit(obj, [
            "id",
            "first_name",
            "last_name",
            "specializations",
            "educations",
            "on_call",
            "visiting_hours",
            "availability",
          ]),
          specializations: _.uniq(obj.specializations).join(),
          educations: _.uniq(obj.educations).join(),
          on_call: obj.on_call === 1 ? true : false,
          visiting_hours: obj.visiting_hours.display,
          availability: this.getAvailabilityAttribute(obj.visiting_hours),
          full_name: `Dr. ${obj.first_name} ${obj.last_name}`.trim(),
          url: `/doctor/${obj?.slug}`,
          display_picture: obj.media
            ? {
                url: getImageUrl(obj?.media, "facility_profile_desktop"),
                alt_text: `${obj?.first_name}'s profile picture`,
              }
            : {},
        };
      });
      const total = await doctors.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      return new PageDto(result, pageMetaDto);
    } catch (error) {
      console.log("error =>", error);
    }
  }

  convertTime12to24 = (time12h) => {
    try {
      const [time, modifier] = time12h.split(" ");

      let [hours, minutes] = time.split(":");

      if (hours === "12") {
        hours = "00";
      }

      if (modifier === "pm") {
        hours = parseInt(hours, 10) + 12;
      }

      return `${hours}:${minutes}`;
    } catch (error) {
      console.log("error =>", error);
    }
  };

  find_available_now(times) {
    try {
      let flag = false;
      let now = new Date();
      let last_leaving_time = 0;
      let temp_array = {};
      let text = now.toLocaleTimeString();
      let currentTimeIn24hrs: any = this.convertTime12to24(text);
      let currentTimeInMilliSeconds =
        Number(currentTimeIn24hrs.split(":")[0]) * 60 * 60 * 1000 +
        Number(currentTimeIn24hrs.split(":")[1]) * 60 * 1000;
      times.forEach((time) => {
        let vis: any = this.convertTime12to24(time.visiting_time);

        let lea: any = this.convertTime12to24(time.leaving_time);
        let visiting_time =
          Number(vis.split(":")[0]) * 60 * 60 * 1000 +
          Number(vis.split(":")[1]) * 60 * 1000;
        let leaving_time =
          Number(lea.split(":")[0]) * 60 * 60 * 1000 +
          Number(lea.split(":")[1]) * 60 * 1000;

        if (
          visiting_time <= currentTimeInMilliSeconds &&
          currentTimeInMilliSeconds <= leaving_time
        ) {
          if (leaving_time - currentTimeInMilliSeconds > 7200000) {
            temp_array = {
              message: "Available Now",
            };
          } else {
            temp_array = {
              message: `Available till ${time.leaving_time}`,
            };
          }
          flag = true;
        }
        last_leaving_time =
          leaving_time > last_leaving_time ? leaving_time : last_leaving_time;
      });
      if (!flag) {
        if (currentTimeInMilliSeconds > last_leaving_time) {
          temp_array = {
            message: "Visits next on",
          };
        } else {
          temp_array = {
            message: "Available today",
            time: times,
          };
        }
      }

      return temp_array;
    } catch (error) {
      console.log("error =>", error);
    }
  }

  getAvailabilityAttribute(visiting_hours) {
    try {
      let result = {};
      if (visiting_hours.available) {
        let todayDate = new Date();
        /** For sorting open hours in order */
        let days: any = [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ]; // Defining the order of days in a week
        let todayDay = days[todayDate.getDay()];
        let flag = true;

        if (visiting_hours.available[todayDay]) {
          let result: any = this.find_available_now(
            visiting_hours.available[todayDay]
          );
          if (result.message == "Visits next on") {
            flag = false;
          }
        }
        let daysNew = [];
        if (!visiting_hours.available[todayDay] || flag == false) {
          daysNew = daysNew.concat(
            days.slice(todayDate.getDay() + 1, days.length),
            days.slice(0, todayDate.getDay())
          );

          for (let i = 0; i < daysNew.length; i++) {
            if (visiting_hours.available[daysNew[i]]) {
              result = {
                message: "Next available - " + daysNew[i],
                time: visiting_hours.available[daysNew[i]],
              };
              break;
            }
          }
        }
      }

      return result;
    } catch (error) {
      console.log("error =>", error);
    }
  }

  async profile(facilitySlug: string) {
    try {
      this.page = await cls.get("page");
      this.facility = getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select([
          "facility.id AS id",
          "facility.type AS type",
          "facility.name AS name",
          "facility.status_id AS status_id",
          "facility.established_in AS established_in",
          "facility.website AS website",
          "facility.beds AS beds",
          "facility.ambulance AS ambulance",
          "facility.city_id AS city_id",
          "facility.area_id AS area_id",
          "facility.address_line AS address_line",
          "facility.additional_address_line AS additional_address_line",
          "facility.landmark AS landmark",
          "facility.surrounding AS surrounding",
          "facility.main_content AS main_content",
          "facility.emergency_number AS emergency_number",
          "facility.latitude AS latitude",
          "facility.longitude AS longitude",
          "facility.about AS about",
          "facility.meta_data AS meta_data",
          "facility.country_id AS country_id",
          "fphone.phone AS phone",
          "facility.meta_data AS meta_data",
          "slug.slug AS slug",
          "city.name AS city_name",
          "country.name AS country_name",
          "facility.status_id AS status_id",
          "JSON_OBJECT('name', area.name, 'meta_data', area.metadata) AS area",
          "coalesce(JSON_ARRAYAGG(JSON_OBJECT('service', `faminity`.`name`, 'category', `faminity`.`type`))) AS amenities",
          "coalesce(JSON_ARRAYAGG(JSON_OBJECT('name', `achievements`.`name`,'year', `achievements`.`year`))) AS achievements",
          "JSON_ARRAYAGG(JSON_OBJECT('name', `media`.`name`, 'purpose', `media`.`purpose`)) AS media",
          "JSON_ARRAYAGG(JSON_OBJECT('method', `payment_method`.`method`)) AS payment_methods",
          "JSON_ARRAYAGG(JSON_OBJECT('name',`accreditator`.`name`,'abbreviation', `accreditator`.`abbreviation`,'url',`accreditator`.`website`,'media',`accreditator`.`media_url`)) AS accreditations",
          "JSON_ARRAYAGG(JSON_OBJECT('title',`pstory`.`title`,'description', `pstory`.`description`,'url',`page`.`url`)) AS patient_stories",
        ])
        .addSelect(
          "(select Count(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
          "doctors_count"
        )
        .innerJoin("slug.facility", "facility")
        .leftJoin("facility.amenities", "faminity")
        .leftJoin("facility.patient_stories", "patientStories")
        .leftJoin(
          "patientStories.patient_stories",
          "pstory",
          "patient_story_owner_type='Facility'"
        )
        .leftJoin(Page, "page", "page.id=pstory.page_id")
        .leftJoin("facility.accreditations", "accreditations")
        .leftJoin("accreditations.accreditator", "accreditator")
        .leftJoin(
          "facility.media",
          "media",
          "media.entity_id = facility.id AND media.entity_type = 'Facility'"
        )
        .leftJoin("facility.phones", "fphone")
        .leftJoin("facility.area", "area", "area.id = facility.area_id")
        .leftJoin("facility.city", "city", "city.id = facility.city_id")
        .leftJoin(
          "facility.country",
          "country",
          "country.id = facility.country_id"
        )
        .leftJoin(
          "facility.achievements",
          "achievements",
          "achievements.facility_id = facility.id"
        )
        .leftJoin(
          "facility.payment_methods",
          "payment_method",
          "payment_method.facility_id = facility.id"
        )
        .where("slug.slug = :facilitySlug", { facilitySlug })
        // .andWhere("facility.status_id = 1")
        .andWhere("slug.sluggable_type = 'Facility'");
      return this.facility.getRawOne();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async listing(
    { pageType, category, city_state_country, area },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      this.page = await cls.get("page");
      const queryBuilder = getQueryManager().createQueryBuilder(
        Facility,
        "facility"
      );
      this.facilities = queryBuilder
        .select(["facility.id AS id"])
        .where("facility.status_id = 1");

      if (pageType === "hospital_city_listing") {
        // TODO
        // $this->listingType == 'hospital_city_listing' ? ['area.slug', 'city.slug'] : ['area', 'city'],
      }

      /** Fetching all facilities (service/specialization) belonging specified category */
      if (category) await this.addServicesSpecializationsQuery(category);

      const facilityIds = [
        ...this.specializationOwnersIds,
        ...this.serviceProvidersIds,
      ];

      /** Including (country/state/city/area) filter to query builder */
      switch (true) {
        case [
          "hospital_category_india_listing",
          "clinic_category_india_listing",
          "hospital_category_city_listing",
          "clinic_category_city_listing",
        ].includes(pageType):
          await this.prepareCategoryListingQuery({
            pageType,
            city_state_country,
          });
          break;
        case [
          "hospital_category_state_listing",
          "clinic_category_state_listing",
          "hospital_state_listing",
          "clinic_state_listing",
        ].includes(pageType):
          this.prepareHospitalStateOrClinicStateListingQuery({
            pageType,
            city_state_country,
          });
          break;
        case [
          "hospital_city_listing",
          "clinic_city_listing",
          "hospital_area_listing",
          "clinic_area_listing",
        ].includes(pageType):
          this.prepareCityAreaListingQuery({
            pageType,
            city_state_country,
            area,
          });
          break;
        case ["hospital_india", "clinic_india"].includes(pageType):
          this.prepareHospitalIndiaOrClinicIndiaListingQuery({
            pageType,
          });
          break;
        case [
          "hospital_country_listing",
          "hospital_category_country_listing",
          "clinic_country_listing",
        ].includes(pageType):
          await this.prepareHospitalOrClinicCountryListingQuery({
            pageType,
            city_state_country,
          });
          break;
        default:
          break;
      }

      // const FacilitiesData = await this.facilities.getRawMany();

      /** Ids of facilities belongs to all categories */
      // const FacilityExcludingCategoryIds = _.map(FacilitiesData, "id");

      // /** Including (service/specialization) of specified category filter to query builder */
      // if (category) await this.addServicesSpecializationsQuery(category);

      /** Fetching all facilities which belongs to either specified (country/state/city/area)
       * or (service/specialization) of specified category
       */
      // let facilitiesIds: number[] = [];
      if (category) {
        // facilitiesIds = [
        //   ...FacilityExcludingCategoryIds,
        //   ...this.specializationOwnersIds,
        //   ...this.serviceProvidersIds,
        // ];
        this.facilities =
          // getQueryManager()
          //   .createQueryBuilder(Facility, "facility")
          //   .select(["facility.id AS id"])
          this.facilities.andWhere("facility.id IN (:...facilityIds)", {
            facilityIds,
          });
      }

      // .andWhere("facility.type = 'Clinic'");

      /** Fetching if there are custom facility listing provided in Custom Page */
      let orderedFacilities: number[] = [];
      let pageMeta = this.page?.meta_data?.ordered_facilities;

      if (pageMeta?.length > 0) {
        orderedFacilities = _.map(pageMeta, "id");
      }
      orderedFacilities = orderedFacilities.reverse();
      if (orderedFacilities?.length > 0) {
        this.facilities = this.facilities
          .orderBy(`field(facility.id, ${orderedFacilities})`, "DESC")
          .orWhere("facility.id IN (:...orderedFacilities)", {
            orderedFacilities,
          });
      }
      let resultedFacilityIds = await this.facilities
        .offset(pageOptionsDto?.skip)
        .limit(pageOptionsDto?.perPage)
        .getRawMany();

      resultedFacilityIds = resultedFacilityIds.map((obj: { id: number }) => {
        return obj.id;
      });

      /** Fetching all the relations for very small number of facilities (default: 10) */
      let result: any = getQueryManager()
        .createQueryBuilder(Facility, "facility")
        .select([
          "facility.id AS id",
          "facility.type AS type",
          "facility.name AS name",
          "facility.status_id AS status_id",
          "facility.established_in AS established_in",
          "facility.website AS website",
          "facility.beds AS beds",
          "facility.ambulance AS ambulance",
          "facility.address_line AS address_line",
          "facility.additional_address_line AS additional_address_line",
          "facility.landmark AS landmark",
          "facility.emergency_number AS emergency_number",
          "facility.latitude AS latitude",
          "facility.longitude AS longitude",
          "facility.about AS about",
          "fphone.phone AS phone",
          "facility.meta_data AS meta_data",
          "media.name AS media",
          "slug.slug AS slug",
          "city.name AS city_name",
          "country.name AS country_name",
          "JSON_OBJECT('name', area.name, 'meta_data', area.metadata) AS area",
        ])
        .addSelect(
          "(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
          "doctors_count"
        )
        .where("facility.id IN (:...resultedFacilityIds)", {
          resultedFacilityIds,
        })
        .leftJoin(
          "facility.media",
          "media",
          "media.entity_id = facility.id AND media.entity_type = 'Facility' AND media.purpose = 'logo'"
        )
        .innerJoin(
          "facility.slug",
          "slug",
          "slug.sluggable_id = facility.id  AND slug.sluggable_type = 'Facility'"
        )
        .leftJoin(
          "facility.phones",
          "fphone",
          "fphone.facility_id = facility.id"
        )
        .leftJoin("facility.area", "area", "area.id = facility.area_id")
        .leftJoin("facility.city", "city", "city.id = facility.city_id")
        .leftJoin(
          "facility.country",
          "country",
          "country.id = facility.country_id"
        );
      //   .leftJoin(
      //     FacilityAmenity,
      //     "faminity",
      //     "faminity.facility_id = facility.id"
      //   );
      // // .leftJoin("facility.amenities", "faminity");
      if (orderedFacilities.length > 0) {
        result = result.orderBy(
          `field(facility.id, ${orderedFacilities})`,
          "DESC"
        );
      }

      result = await result
        .orderBy("doctors_count", "DESC")
        .groupBy("facility.id")
        .limit(10)
        .getRawMany();

      result = result.map((facility) => {
        return {
          ...facility,
          page_meta: _.find(pageMeta, (meta) => {
            if (facility.id === meta?.id) return true;
          }),
        };
      });
      const total = await queryBuilder.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      return new PageDto(result, pageMetaDto);
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareCategoryListingQuery({
    pageType,
    city_state_country,
  }) {
    let facilityType = "Hospital";
    let listingType = "Country";
    if (
      [
        "clinic_category_india_listing",
        "clinic_category_city_listing",
      ].includes(pageType)
    ) {
      facilityType = "Clinic";
    }

    if (
      [
        "hospital_category_city_listing",
        "clinic_category_city_listing",
      ].includes(pageType)
    ) {
      listingType = "City";
    }

    this.facilities.andWhere("facility.type = :facilityType", {
      facilityType,
    });

    if (listingType === "Country") {
      this.facilities.andWhere("facility.country_id = :countryId", {
        countryId: 101, // for India
      });
    }

    if (listingType === "City") {
      this.facilities.andWhere("facility.city_id = :cityId", {
        cityId: city_state_country,
      });
    }
  }

  protected async prepareHospitalStateOrClinicStateListingQuery({
    pageType,
    city_state_country,
  }) {
    let facilityType = "Hospital";
    if (
      ["clinic_category_state_listing", "clinic_state_listing"].includes(
        pageType
      )
    ) {
      facilityType = "Clinic";
    }

    this.facilities
      .andWhere("facility.type = :facilityType", { facilityType })
      .innerJoin("facility.city", "city", "city.state_id = :stateId", {
        stateId: city_state_country,
      });
  }

  protected async prepareHospitalOrClinicCountryListingQuery({
    pageType,
    city_state_country,
  }) {
    let facilityType = "Hospital";
    if (
      ["clinic_category_country_listing", "clinic_country_listing"].includes(
        pageType
      )
    ) {
      facilityType = "Clinic";
    }

    this.facilities
      .andWhere("facility.type = :facilityType", { facilityType })
      .andWhere("facility.country_id = :countryId", {
        countryId: city_state_country,
      });
  }

  protected async prepareCityAreaListingQuery({
    pageType,
    city_state_country,
    area,
  }) {
    let cityId = city_state_country;
    let facilityType = "Hospital";
    if (["clinic_city_listing", "clinic_area_listing"].includes(pageType)) {
      facilityType = "Clinic";
    }

    this.facilities.andWhere("facility.type = :facilityType", { facilityType });
    if (cityId && !area) {
      this.facilities.andWhere("facility.city_id = :cityId", { cityId });
    } else if (cityId && area) {
      if (area?.area_metadata?.nearby_localities?.length > 0) {
        // Ids of 5 nearby areas to the main area. Ids are odered in increasing order of distance from main Area.
        const LevelOneNearByAreaIds = area.area_metadata.nearby_localities
          .sort((a: string, b: string) => {
            //sorting in ascending order
            return parseFloat(a) - parseFloat(b);
          })
          .map((obj: { id: number }) => {
            return obj.id;
          });
        let areaIds = [area.area_id, ...LevelOneNearByAreaIds];

        this.facilities.andWhere("facility.area_id In (:...areaIds)", {
          areaIds,
        });
      }
      //in case the meta tag is absent then the else part will be used to display the hospitals only in the area given in the slug
      else {
        this.facilities.andWhere("facility.area_id = :areaId", {
          areaId: area.area_id,
        });
      }
    }
  }

  protected async prepareHospitalIndiaOrClinicIndiaListingQuery({ pageType }) {
    let facilityType = "Hospital";
    if (["clinic_india"].includes(pageType)) {
      facilityType = "Clinic";
    }
    this.facilities
      .andWhere("facility.type = :facilityType", { facilityType })
      .andWhere("facility.country_id = 101"); // for India
  }

  protected async addServicesSpecializationsQuery(category: {
    category_id: number;
  }) {
    try {
      if (category) {
        let serviceIds = await this.categoryRepo.getCategoryServiceIds(
          category?.category_id
        );
        let specializationIds =
          await this.categoryRepo.getCategorySpecializationIds(
            category?.category_id
          );

        serviceIds =
          serviceIds?.concat(
            parseInt(this.page?.meta_data?.query_parameters?.services, 10) || []
          ) || [];
        specializationIds =
          specializationIds?.concat(
            parseInt(
              this.page?.meta_data?.query_parameters?.specializations,
              10
            ) || []
          ) || [];

        if (serviceIds?.length > 0) {
          const ProviderIds = await getQueryManager()
            .createQueryBuilder(ServiceProvider, "sp")
            .select(["sp.service_providers_id AS provider_id"])
            .where("sp.service_id IN (:...serviceIds)", { serviceIds })
            .andWhere("sp.service_providers_type = 'Facility'")
            .getRawMany();

          this.serviceProvidersIds = ProviderIds.map((obj) => {
            return obj.provider_id;
          });
        }
        if (specializationIds?.length > 0) {
          const OwnerIds = await getQueryManager()
            .createQueryBuilder(SpecializationOwner, "so")
            .select(["so.specialization_owners_id AS owner_id"])
            .where("so.specialization_id IN (:...specializationIds)", {
              specializationIds,
            })
            .andWhere("so.specialization_owners_type = 'Facility'")
            .getRawMany();

          this.specializationOwnersIds = OwnerIds.map((obj) => {
            return obj.owner_id;
          });
        }
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default FacilityRepository;
