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
import { Page } from "../entity/page.entity";
import DbException from "../exceptions/Db.exception";
import { FacilityRating } from "../entity/facilityRating.entity";
class FacilityRepository {
  protected facilities: any;
  protected category: any;
  protected page: any;
  protected facility: any;
  protected resultedFacilityIds: number[] = [];
  protected specializationOwnersIds: number[] = [];
  protected serviceProvidersIds: number[] = [];
  protected categoryRepo = container.cradle.categoryRepo;

  async addRating(facilityId: number, _rating: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(FacilityRating)
        .values({
          facility_id: facilityId,
          rating: _rating,
          created_at: new Date(),
        })
        .execute();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getProfileForDoctorsListing(page: Page, facilitySlug: string) {
    try {
      this.page = page;
      let facility = getQueryManager()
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
        .andWhere("slug.sluggable_type = 'Facility'")
        .getRawOne();
      this.resetValues();
      return facility;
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
          .innerJoin(Specialization, "spec", "spec.id = so.specialization_id")
          .addSelect("JSON_ARRAYAGG(spec.name) AS specializations");
      } else {
        doctors
          .leftJoin(
            SpecializationOwner,
            "so",
            "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor'"
          )
          .innerJoin(Specialization, "spec", "spec.id = so.specialization_id")
          .addSelect("JSON_ARRAYAGG(spec.name) AS specializations");
      }
      doctors = doctors.where("dv.facility_id = :facilityId", { facilityId });

      let result = await doctors
        .groupBy("doctor.id")
        .offset(pageOptionsDto?.skip)
        .limit(pageOptionsDto?.perPage)
        .getRawMany();
      const total = await doctors.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      this.resetValues();
      return new PageDto(result, pageMetaDto);
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async profile(page: Page, facilitySlug: string) {
    try {
      this.page = page;
      let facility = getQueryManager()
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
        .andWhere("slug.sluggable_type = 'Facility'")
        .getRawOne();
      this.resetValues();
      return facility;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async listing(
    page: Page,
    { pageType, category, city_state_country, area },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      this.page = page;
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

      let result: any = [];
      /** Fetching all the relations for very small number of facilities (default: 10) */
      if (resultedFacilityIds.length > 0) {
        result = getQueryManager()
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
        // .orderBy(`field(facility.id, ${resultedFacilityIds})`);
        //   .leftJoin(
        //     FacilityAmenity,
        //     "faminity",
        //     "faminity.facility_id = facility.id"
        //   );
        // // .leftJoin("facility.amenities", "faminity");
        if (orderedFacilities.length > 0) {
          result = result.orderBy(`field(facility.id, ${resultedFacilityIds})`);
        } else {
          result = result.orderBy("doctors_count", "DESC");
        }

        result = await result
          // .orderBy("doctors_count", "DESC")
          .where("facility.id IN (:...resultedFacilityIds)", {
            resultedFacilityIds,
          })
          .andWhere("facility.status_id = 1")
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
      }
      const total = await queryBuilder.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      this.resetValues();
      return new PageDto(result, pageMetaDto);
    } catch (error: any) {
      throw new DbException({ message: error?.message, error });
    }
  }

  protected async prepareCategoryListingQuery({
    pageType,
    city_state_country,
  }) {
    try {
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
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareHospitalStateOrClinicStateListingQuery({
    pageType,
    city_state_country,
  }) {
    try {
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
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareHospitalOrClinicCountryListingQuery({
    pageType,
    city_state_country,
  }) {
    try {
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
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareCityAreaListingQuery({
    pageType,
    city_state_country,
    area,
  }) {
    try {
      let cityId = city_state_country;
      let facilityType = "Hospital";
      if (["clinic_city_listing", "clinic_area_listing"].includes(pageType)) {
        facilityType = "Clinic";
      }

      this.facilities.andWhere("facility.type = :facilityType", {
        facilityType,
      });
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
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareHospitalIndiaOrClinicIndiaListingQuery({ pageType }) {
    try {
      let facilityType = "Hospital";
      if (["clinic_india"].includes(pageType)) {
        facilityType = "Clinic";
      }
      this.facilities
        .andWhere("facility.type = :facilityType", { facilityType })
        .andWhere("facility.country_id = 101"); // for India
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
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

  resetValues() {
    this.facilities = null;
    this.category = null;
    this.page = null;
    this.facility = null;
    this.resultedFacilityIds = [];
    this.specializationOwnersIds = [];
    this.serviceProvidersIds = [];
  }
}

export default FacilityRepository;
