import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import { Area } from "../entity/area.entity";
import { City } from "../entity/city.entity";
import { Country } from "../entity/country.entity";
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
import { FacilityAccreditation } from "../entity/facilityAccreditations.entity";
import { Accreditator } from "../entity/accreditator.entity";
import { PatientStory } from "../entity/patientStory.entity";
import { PatientStoryOwner } from "../entity/patientStoryOwner.entity";
import { Page } from "../entity/page.entity";

class FacilityRepository {
  protected facilities: any;
  protected category: any;
  protected page: any;
  protected facility: any;
  protected resultedFacilityIds: any;
  protected specializationOwnersIds: any;
  protected serviceProvidersIds: any;
  protected categoryRepo = container.cradle.categoryRepo;
  async profile(facilitySlug: string) {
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
        "JSON_OBJECT('name', area.name, 'meta_data', area.metadata) AS area",
        "coalesce(JSON_ARRAYAGG(JSON_OBJECT('service', `faminity`.`name`, 'category', `faminity`.`type`))) AS amenities",
        "JSON_ARRAYAGG(JSON_OBJECT('name', `achievements`.`name`)) AS achievements",
        "JSON_ARRAYAGG(JSON_OBJECT('name', `media`.`name`, 'purpose', `media`.`purpose`)) AS media",
        "JSON_ARRAYAGG(JSON_OBJECT('method', `payment_method`.`method`)) AS payment_methods",
        "JSON_ARRAYAGG(JSON_OBJECT('name',`accreditator`.`name`,'abbreviation', `accreditator`.`abbreviation`,'url',`accreditator`.`website`)) AS accreditations",
        "JSON_ARRAYAGG(JSON_OBJECT('title',`pstory`.`title`,'description', `pstory`.`description`,'url',`page`.`url`)) AS patient_stories",
      ])
      .addSelect(
        "(select Count(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
        "doctors_count"
      )
      .innerJoin("slug.facility", "facility")
      .leftJoin("facility.amenities", "faminity")
      .leftJoin(
        PatientStoryOwner,
        "psowner",
        "psowner.patient_story_owner_id=facility.id and patient_story_owner_type='Facility'"
      )
      .leftJoin(PatientStory, "pstory", "pstory.id=psowner.patient_story_id")
      .leftJoin(Page, "page", "page.id=pstory.page_id")
      .leftJoin(
        FacilityAccreditation,
        "accreditations",
        "accreditations.facility_id = facility.id"
      )
      .leftJoin(
        Accreditator,
        "accreditator",
        "accreditator.id=accreditations.accreditator_id"
      )
      .leftJoin(
        Media,
        "media",
        "media.entity_id = facility.id AND media.entity_type = 'Facility'"
      )
      .leftJoin(FacilityPhone, "fphone", "fphone.facility_id = facility.id")
      .leftJoin(Area, "area", "area.id = facility.area_id")
      .leftJoin(City, "city", "city.id = facility.city_id")
      .leftJoin(Country, "country", "country.id = facility.country_id")
      .leftJoin(
        FacilityAchievement,
        "achievements",
        "achievements.facility_id = facility.id"
      )
      .leftJoin(
        FacilityPaymentMethod,
        "payment_method",
        "payment_method.facility_id = facility.id"
      )
      .where("slug.slug = :facilitySlug", { facilitySlug })
      .andWhere("facility.status_id = 1")
      .andWhere("slug.sluggable_type = 'Facility'");
    return this.facility.getRawOne();
  }

  async listing(
    { pageType, category, city_state_country, area },
    pageOptionsDto: PageOptionsDto
  ) {
    const queryBuilder = getQueryManager().createQueryBuilder(
      Facility,
      "facility"
    );
    this.page = await cls.get("page");
    this.facilities = queryBuilder
      .select(["facility.id AS id"])
      .where("facility.status_id = 1");

    if (pageType === "hospital_city_listing") {
      // TODO
      // $this->listingType == 'hospital_city_listing' ? ['area.slug', 'city.slug'] : ['area', 'city'],
    }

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

    const FacilitiesData = await this.facilities.getRawMany();
    const CountryStateCityFacilityIds = _.map(FacilitiesData, "id");

    /** Including (service/specialization) of specified category filter to query builder */

    if (category) await this.addServicesSpecializationsQuery(category);

    /** Fetching all facilities which belongs to either specified (country/state/city/area)
     * or (service/specialization) of specified category
     */
    let facilitiesIds = [...CountryStateCityFacilityIds];
    if (category) {
      facilitiesIds = [
        ...facilitiesIds,
        ...this.specializationOwnersIds,
        ...this.serviceProvidersIds,
      ];
    }
    let resultedFacilityIds: any = getQueryManager()
      .createQueryBuilder(Facility, "facility")
      .select(["facility.id AS id"])
      .where("facility.id IN (:...facilitiesIds)", {
        facilitiesIds,
      });

    /** Fetching if there are custom facility listing provided in Custom Page */
    let orderedFacilities: number[] = [];
    let pageMeta = this.page?.meta_data?.ordered_facilities;

    if (pageMeta?.length > 0) {
      orderedFacilities = _.map(pageMeta, "id");
    }
    orderedFacilities = orderedFacilities.reverse();
    if (orderedFacilities?.length > 0) {
      resultedFacilityIds = resultedFacilityIds
        // .orderBy(`field(facility.id, ${orderedFacilities})`, "DESC")
        .orWhere("facility.id IN (:...orderedFacilities)", {
          orderedFacilities,
        });
    }
    resultedFacilityIds = await resultedFacilityIds
      .skip(pageOptionsDto?.skip)
      .take(pageOptionsDto?.perPage)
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
        "JSON_ARRAYAGG(JSON_OBJECT('name', `faminity`.`name`, 'type', `faminity`.`type`)) AS amenities",
      ])
      .addSelect(
        "(select Count(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
        "doctors_count"
      )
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
      );
    if (orderedFacilities.length > 0) {
      result = result.orderBy(
        `field(facility.id, ${orderedFacilities})`,
        "DESC"
      );
    }
    result = await result
      // .orderBy('doctors_count', 'DESC')
      .groupBy("facility.id")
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
  }

  protected async prepareCategoryListingQuery({
    pageType,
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
  }

  protected async prepareHospitalStateOrClinicStateListingQuery({
    pageType,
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
  }

  protected async prepareHospitalOrClinicCountryListingQuery({
    pageType,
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
        } else if (serviceIds?.length === 0 && specializationIds?.length > 0) {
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
        } else if (serviceIds?.length > 0 && specializationIds?.length === 0) {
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
      }
    } catch (error) {
      console.error("ERROR => ", error);
    }
  }
}

export default FacilityRepository;
