import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { Area } from "../entity/area.entity";
import { City } from "../entity/city.entity";
import { Country } from "../entity/country.entity";
import { DoctorVisit } from "../entity/doctorVisit.entity";
import { Facility } from "../entity/facility.entity";
import { FacilityAchievement } from "../entity/facilityAchievement.entity";
import { FacilityAmenity } from "../entity/facilityAmenity.entity";
import { FacilityPaymentMethod } from "../entity/facilityPaymentMethod.entity";
import { FacilityPhone } from "../entity/facilityPhone.entity";
import { Media } from "../entity/media.entity";
import { ServiceProvider } from "../entity/serviceProvider.entity";
import { Slug } from "../entity/slug.entity";
import { SpecializationOwner } from "../entity/specializationOwner.entity";
import { State } from "../entity/state.entity";
import { container } from "../loaders/container";
import cls from "../plugins/cls";
import { QueryBuilder } from "typeorm";

class FacilityRepository {
  protected facilities: any;
  protected category: any;
  protected page: any;
  protected facility: any;
  protected resultedFacilityIds: any;
  protected specializationOwnersIds: any;
  protected serviceProvidersIds: any;
  protected categoryRepo = container.cradle.categoryRepo;
  async profile(facilitySlug) {
    this.page = await cls.get("page");
    this.facility = await getQueryManager()
      .createQueryBuilder(Slug, "slug")
      .select([
        "facility.id",
        "facility.type",
        "facility.name",
        "facility.status_id",
        "slug",
        // "url",
        "facility.established_in",
        "facility.website",
        "facility.beds",
        "facility.ambulance",
        "facility.city_id",
        "facility.area_id",
        "facility.address_line",
        "facility.additional_address_line",
        "facility.landmark",
        "facility.emergency_number",
        "facility.latitude",
        "facility.about",
        "facility.main_content",
        "facility.surrounding",
        "facility.meta_data",
        "facility.longitude",
        "facility.country_id",
        "faminity.name",
        "faminity.type",
        "area.name",
        "area.metadata",
        "city.name",
        "country.name",
        "achievements.name",
        "payment_method.method",
        // "dv.doctor_id",
      ])

      .where("slug.slug=:facilitySlug", { facilitySlug })
      .innerJoin(
        Facility,
        "facility",
        "slug.sluggable_id=facility.id AND slug.sluggable_type='Facility'"
      )
      .innerJoin(
        Media,
        "media",
        "media.entity_id = facility.id AND media.entity_type = 'Facility' AND media.purpose = 'logo'"
      )
      .leftJoin(
        FacilityAmenity,
        "faminity",
        "faminity.facility_id = facility.id"
      )
      .leftJoin(FacilityPhone, "fphone", "fphone.facility_id = facility.id")
      .leftJoin(Area, "area", "area.id = facility.area_id")
      .leftJoin(City, "city", "city.id = facility.city_id")
      .leftJoin(Country, "country", "country.id=facility.country_id")
      .leftJoin(
        FacilityAchievement,
        "achievements",
        "achievements.facility_id=facility.id"
      )
      .leftJoin(
        FacilityPaymentMethod,
        "payment_method",
        "payment_method.facility_id=facility.id"
      );
    return this.facility.getRawMany();
  }

  async listing({ pageType, category, city_state_country, area }) {
    this.page = await cls.get("page");
    this.facilities = getQueryManager()
      .createQueryBuilder(Facility, "facility")
      .select(["facility.id AS id"])
      // .addSelect(
      //   "(select Count(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
      //   "doctors_count"
      // )
      .where("facility.status_id = 1");

    if (pageType === "hospital_city_listing") {
      // TODO
      // $this->listingType == 'hospital_city_listing' ? ['area.slug', 'city.slug'] : ['area', 'city'],
    }
    // console.log(pageType);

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
          category,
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
          category,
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
          category,
          city_state_country,
        });
        break;
      default:
        break;
    }

    const FacilitiesData = await this.facilities.getRawMany();
    const CountryStateCityFacilityIds = _.map(FacilitiesData, "id");

    /** Including (service/specialization) of specified category filter to query builder */

    await this.addServicesSpecializationsQuery(category);

    /** Fetching all facilities which belongs to either specified (country/state/city/area)
     * or (service/specialization) of specified category
     */

    let resultedFacilityIds: any = getQueryManager()
      .createQueryBuilder(Facility, "facility")
      .select(["facility.id AS id"])
      .where("facility.id IN (:...facilityIds)", {
        facilityIds: [
          ...CountryStateCityFacilityIds,
          ...this.specializationOwnersIds,
          ...this.serviceProvidersIds,
        ],
      });

    /** Fetching if there are custom facility listing provided in Custom Page */
    let orderedFacilities: number[] = [];
    let pageMeta = this.page?.meta_data?.ordered_facilities;
    let pageMetaLength = pageMeta?.length;

    if (pageMetaLength > 0) {
      orderedFacilities = _.map(pageMeta, "id");
    }
    orderedFacilities = orderedFacilities.reverse();

    if (orderedFacilities?.length > 0) {
      resultedFacilityIds = resultedFacilityIds
        .orderBy(`field(facility.id, ${orderedFacilities})`, "DESC")
        .orWhere("facility.id IN (:...orderedFacilities)", {
          orderedFacilities,
        });
    }
    resultedFacilityIds = await resultedFacilityIds.limit(10).getRawMany();
    resultedFacilityIds = resultedFacilityIds.map((obj) => {
      return obj.id;
    });

    /** Fetching all the relations for very small number of facilities (default: 10) */
    const Result = await getQueryManager()
      .createQueryBuilder(Facility, "facility")
      .select([
        // "faminity",
        "facility.id",
        "facility.type",
        "facility.name",
        "facility.status_id",
        // "facility.slug",
        // "url",
        "facility.established_in",
        "facility.website",
        "facility.beds",
        "facility.ambulance",
        "facility.city_id",
        "facility.area_id",
        "facility.address_line",
        "facility.additional_address_line",
        "facility.landmark",
        "facility.emergency_number",
        "facility.latitude",
        "facility.about",
        "facility.meta_data",
        "facility.longitude",
        "facility.country_id",
        "media.name",
        "slug.slug",
        // "faminity.name",
        // "faminity.type",
        "city.name",
        "area.metadata",
        "area.name",
        "country.name",
        "fphone.phone",
        "JSON_ARRAYAGG(JSON_OBJECT('name', `faminity`.`name`, 'type', `faminity`.`type`)) AS amenities",
      ])
      .where("facility.id IN (:...resultedFacilityIds)", {
        resultedFacilityIds,
      })
      .leftJoin(
        Media,
        "media",
        "media.entity_id = facility.id AND media.entity_type = 'Facility' AND media.purpose = 'logo'"
      )
      .innerJoin(
        Slug,
        "slug",
        "slug.sluggable_id = facility.id  AND slug.sluggable_type = 'Facility'"
      )
      .leftJoin(FacilityPhone, "fphone", "fphone.facility_id = facility.id")
      .leftJoin(Area, "area", "area.id = facility.area_id")
      .leftJoin(City, "city", "city.id = facility.city_id")
      .leftJoin(Country, "country", "country.id = facility.country_id")
      .leftJoin(
        FacilityAmenity,
        "faminity",
        "faminity.facility_id = facility.id"
      )
      .orderBy(`field(facility.id, ${orderedFacilities})`, "DESC")
      .groupBy("facility.id")
      .getRawMany();

    return Result;
  }

  protected async prepareCategoryListingQuery({
    pageType,
    category,
    city_state_country,
  }) {
    let facilityType = "Hospital";
    let listingType = "Country";
    if (
      [
        "clinic_category_india_listing', 'clinic_category_city_listing",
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

    // const ServiceIds = await this.categoryRepo.getCategoryServiceIds(
    //   category.category_id
    // );

    // const SpecializationIds =
    //   await this.categoryRepo.getCategorySpecializationIds(
    //     category.category_id
    //   );

    // this.addServicesSpecializationsQuery(ServiceIds, SpecializationIds);
  }

  protected async prepareHospitalStateOrClinicStateListingQuery({
    pageType,
    category,
    city_state_country,
  }) {
    let facilityType = "Hospital";
    if (
      ["clinic_category_state_listing', 'clinic_state_listing"].includes(
        pageType
      )
    ) {
      facilityType = "Clinic";
    }

    this.facilities
      .andWhere("facility.type = :facilityType", { facilityType })
      .innerJoin(City, "fcity", "fcity.id = facility.city_id")
      .innerJoin(State, "state", "state.id = fcity.state_id")
      .andWhere("state.id = :stateId", { stateId: city_state_country });

    if (category) {
      const ServiceIds = await this.categoryRepo.getCategoryServiceIds(
        category.category_id
      );

      const SpecializationIds =
        await this.categoryRepo.getCategorySpecializationIds(
          category.category_id
        );
      // this.addServicesSpecializationsQuery(ServiceIds, SpecializationIds);
    }
  }

  protected async prepareHospitalOrClinicCountryListingQuery({
    pageType,
    category,
    city_state_country,
  }) {
    let facilityType = "Hospital";
    if (
      ["clinic_category_country_listing', 'clinic_country_listing"].includes(
        pageType
      )
    ) {
      facilityType = "Clinic";
    }
    // console.log(facilityType);

    this.facilities
      .andWhere("facility.type = :facilityType", { facilityType })
      .andWhere("facility.country_id = :countryId", {
        countryId: city_state_country,
      });
    // console.log(this.facilities);

    if (category) {
      const ServiceIds = await this.categoryRepo.getCategoryServiceIds(
        category.category_id
      );

      const SpecializationIds =
        await this.categoryRepo.getCategorySpecializationIds(
          category.category_id
        );
      // this.addServicesSpecializationsQuery(ServiceIds, SpecializationIds);
    } else {
      // this.addServicesSpecializationsQuery();
    }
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
      if (area?.area_meta_data?.nearby_localities?.length > 0) {
        // Ids of 5 nearby areas to the main area. Ids are odered in increasing order of distance from main Area.
        const LevelOneNearByAreaIds = area?.area_meta_data?.nearby_localities
          .sort((a, b) => {
            //sorting in ascending order
            return parseFloat(a) - parseFloat(b);
          })
          .map((obj) => {
            return obj.id;
          });
        let areaIds = [...area.area_id, ...LevelOneNearByAreaIds];
        this.facilities.andWhere("facility.area_id In (...:areaIds)", {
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
    // this.addServicesSpecializationsQuery();
  }

  protected async prepareHospitalIndiaOrClinicIndiaListingQuery({ pageType }) {
    let facilityType = "Hospital";
    if (["clinic_india"].includes(pageType)) {
      facilityType = "Clinic";
    }
    this.facilities
      .andWhere("facility.type = :facilityType", { facilityType })
      .andWhere("facility.country_id = 101"); // for India
    // this.addServicesSpecializationsQuery();
  }

  protected async addServicesSpecializationsQuery(category) {
    try {
      let serviceIds = await this.categoryRepo.getCategoryServiceIds(
        category.category_id
      );
      let specializationIds =
        await this.categoryRepo.getCategorySpecializationIds(
          category.category_id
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
      // console.log(JSON.stringify(serviceIds), specializationIds);
      if (serviceIds?.length > 0 && specializationIds?.length > 0) {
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
        const ProviderIds = await getQueryManager()
          .createQueryBuilder(ServiceProvider, "sp")
          .select(["sp.service_providers_id AS provider_id"])
          .where("sp.service_id IN (:...serviceIds)", { serviceIds })
          .andWhere("sp.service_providers_type = 'Facility'")
          .getRawMany();

        this.serviceProvidersIds = ProviderIds.map((obj) => {
          return obj.provider_id;
        });

        // this.resultedFacilityIds
        //   .leftJoin(
        //     SpecializationOwner,
        //     "so",
        //     "so.specialization_owners_id = facility.id AND so.specialization_owners_type = 'Facility'"
        //   )
        //   .leftJoin(
        //     ServiceProvider,
        //     "sp",
        //     "sp.service_providers_id = facility.id AND sp.service_providers_type = 'Facility'"
        //   )
        //   .where("so.specialization_id IN (:...specializationIds)", {
        //     specializationIds,
        //   })
        //   .orWhere("sp.service_id IN (:...serviceIds)", { serviceIds });
      } else if (serviceIds?.length === 0 && specializationIds?.length > 0) {
        this.resultedFacilityIds
          .innerJoin(
            SpecializationOwner,
            "so",
            "so.specialization_owners_id = facility.id AND so.specialization_owners_type = 'Facility'"
          )
          .where("so.specialization_id IN (:...specializationIds)", {
            specializationIds,
          });
      } else if (serviceIds?.length > 0 && specializationIds?.length === 0) {
        this.resultedFacilityIds
          .innerJoin(
            ServiceProvider,
            "sp",
            "sp.specializationIds = facility.id AND sp.service_providers_type = 'Facility'"
          )
          .where("sp.service_id IN (:...serviceIds)", { serviceIds });
      }
    } catch (error) {
      console.error("ERROR => ", error);
    }
  }

  protected async fetchFacilities() {
    let orderedFacilities: number[] = [];
    let pageMeta = await cls.get("page")?.meta_data?.ordered_facilities;
    let pageMetaLength = pageMeta.length;
    if (pageMetaLength > 0) {
      orderedFacilities = _.map(pageMeta, "id");
    }
    orderedFacilities = orderedFacilities.reverse();

    if (orderedFacilities?.length > 0) {
      // console.log(orderedFacilities?.length);
      // this.facilities = this.facilities
      //   .orderBy(`field(facility.id, ${orderedFacilities})`, "DESC")
      //   .orWhere("facility.id IN (:...orderedFacilities)", {
      //     orderedFacilities,
      //   });
    }

    this.facilities = await this.facilities
      // .groupBy("facility.id")
      // .orderBy("doctors_count", "DESC")
      .limit(10)
      .getRawMany();
    // .getQuery();
    // console.log(
    //   JSON.stringify(
    //     this.facilities.map((obj) => {
    //       return obj.facility_id;
    //     })
    //   )
    // );
  }
}

export default FacilityRepository;
