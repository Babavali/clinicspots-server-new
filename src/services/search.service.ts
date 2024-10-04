const algoliasearch = require("algoliasearch");
import _ from "lodash";
import config from "../config";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import { ENTITY } from "../utils/enums/entity.enum";
import { getImageUrl } from "./image.service";
import { client } from "../loaders/elasticSearch";

export default class SearchService {
  protected serviceRepo = container.cradle.serviceRepository;
  protected specializationRepo = container.cradle.specializationRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected areaRepo = container.cradle.areaRepo;
  protected cityRepo = container.cradle.cityRepository;
  protected docrepo = container.cradle.doctorRepo;
  protected facilityRepo = container.cradle.facilityRepo;
  protected utilityRepo = container.cradle.utilityRepository;
  protected utilityService = container.cradle.utilityService;
  protected slugRepo = container.cradle.slugRepo;
  protected questionRepo = container.cradle.quesAnsRepository;
  protected facilityService = container.cradle.facilityService;

  async search(keyword: string) {
    // Connect and authenticate with your Algolia app
    const client = algoliasearch(
      config.algolia.appId,
      config.algolia.searchKey
    );

    const index = client.initIndex("search_all_entities");

    return index
      .search(keyword, {
        attributesToRetrieve: [
          "name",
          "city",
          "country",
          "url",
          "type",
          "mysql_id",
        ],
        hitsPerPage: 10,
      })
      .then(({ hits }) => {
        return hits.map((hit) => {
          return {
            name: hit.name,
            city: hit.city,
            country: hit.country,
            url: hit.url,
            type: hit.type,
            mysql_id: hit.mysql_id,
          };
        });
      })
      .catch((err: any) => {
        Logger.error(err);
      });
  }

  async searchServices(keyword: string, doctorId?: number) {
    try {
      return this.serviceRepo.searchServices(keyword, doctorId);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchQuestions(keyword: string) {
    try {
      return this.questionRepo.searchQuestions(keyword);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchDoctorById(id: string) {
    try {
      const doctor = await this.docrepo.searchDoctorById(id);
      const doctorSpecializations =
        await this.utilityRepo.getDoctorSpecializations(
          parseInt(id as string, 10)
        );
      const specializationsArr = doctorSpecializations.map(
        (spec) => spec?.name
      );
      let doctorFacilities: any = await this.utilityRepo.getDoctorFacilities(
        id
      );
      doctorFacilities = await Promise.all(
        doctorFacilities.map(async (facility) => {
          const logo =
            facility.media.name != null
              ? {
                  url: getImageUrl(
                    facility.media.name,
                    "facility_profile_desktop"
                  ),
                  alt_text: `${facility.name}'s logo`,
                }
              : {};

          const full_address = this.facilityService.getFullAddressLine(
            facility.address_line,
            facility.additional_address_line,
            facility.landmark
          );

          const slots =
            (await this.utilityService.getFacilitySlots(
              facility.id,
              doctor.id
            )) || {};

          return {
            ..._.omit(facility, [
              "address_line",
              "additional_address_line",
              "landmark",
              "media",
            ]),
            logo,
            full_address,
            isSlotPresent: Object.keys(slots).length > 0 ? 1 : 0,
          };
        })
      );

      if (doctor) {
        return {
          id: doctor.id,
          name: doctor.full_name,
          slug: doctor.slug,
          phone: doctor.phone ? doctor.phone : null,
          whatsapp_number: doctor.whatsapp_number || null,
          media: doctor?.media
            ? {
                url: getImageUrl(doctor.media, "doctor_profile", "desktop"),
                alt_text: `${doctor.full_name}'s logo`,
              }
            : {},
          specializations: specializationsArr,
          facilities: doctorFacilities,
          gmb_review_url: doctor.gmb_review_url,
        };
      } else {
        return null;
      }
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchFacilityById(id: string) {
    try {
      const facility = await this.facilityRepo.searchFacilityById(id);

      if (facility) {
        return {
          id: facility.id,
          name: facility.name,
          phone: facility?.phone || facility?.emergency_number || null,
          media: facility?.media
            ? {
                url: getImageUrl(facility.media, "facility_profile", "desktop"),
                alt_text: `${facility.name}'s logo`,
              }
            : {},
          gmb_review_url: facility.gmb_review_url,
        };
      } else {
        return null;
      }
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchAssociatedFacilitiesByDoctorId(id: number) {
    try {
      const facilities =
        await this.docrepo.searchAssociatedFacilitiesByDoctorId(id);
      return facilities;
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchDoctors(keyword: string) {
    try {
      return this.docrepo.searchDoctors(keyword);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchFacilities(keyword: string) {
    try {
      return this.facilityRepo.searchFacilities(keyword);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchSpecialities(keyword: string) {
    try {
      if (keyword) {
        const services = await this.serviceRepo.searchServices(keyword);

        const specializations =
          await this.specializationRepo.searchSpecializations(keyword);

        const categories = await this.categoryRepo.searchCategories(keyword);

        const doctors = await this.searchDoctors(keyword);

        const facilities = await this.searchFacilities(keyword);

        const servicesArr = services?.map((service: any) => {
          return {
            id: service.id,
            name: service.name,
            slug: service.slug,
            type: _.startCase(ENTITY.SERVICE.toLowerCase()),
          };
        });

        const specializationsArr = specializations?.map(
          (specialization: any) => {
            return {
              id: specialization.id,
              name: specialization.name,
              slug: specialization.slug,
              type: _.startCase(ENTITY.SPECIALIZATION.toLowerCase()),
            };
          }
        );

        const categoriesArr = categories?.map((category: any) => {
          return {
            id: category.id,
            name: category.name,
            slug: category.slug,
            type: _.startCase(ENTITY.CATEGORY.toLowerCase()),
          };
        });

        const doctorsArr = doctors?.map((doctor: any) => {
          return {
            id: doctor.id,
            name: `${doctor.first_name} ${doctor.last_name}`,
            slug: doctor.slug,
            city_name: doctor.city_name,
            type: _.startCase(ENTITY.DOCTOR.toLowerCase()),
          };
        });

        const facilitiesArr = facilities?.map((facility: any) => {
          return {
            id: facility.id,
            name: facility.name,
            slug: `/${facility.type.toLowerCase()}/${facility.slug}`,
            city_name: facility.city_name,
            type: _.startCase(ENTITY.FACILITY.toLowerCase()),
            area_name: facility.area_name,
          };
        });

        return [
          ...(categoriesArr?.slice(0, 5) || []),
          ...(specializationsArr?.slice(0, 5) || []),
          ...(servicesArr?.slice(0, 5) || []),
          ...(doctorsArr?.slice(0, 5) || []),
          ...(facilitiesArr?.slice(0, 5) || []),
        ];
      } else return [];
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchLocations(keyword: string) {
    try {
      if (keyword) {
        const areas = await this.areaRepo.searchAreas(keyword);
        const cities = await this.cityRepo.searchCities(keyword);

        const areasArr = areas?.map((area: any) => {
          return {
            id: area.id,
            name: area.name,
            slug: `${area.city_slug}/${area.slug}`,
            city_name: area.city_name,
            city_slug: area.city_slug,
            state_name: area.state_name,
            type: _.startCase(ENTITY.AREA.toLowerCase()),
          };
        });
        const citiesArr = cities?.map((city: any) => {
          return {
            id: city.id,
            name: city.name,
            slug: city.slug,
            state_name: city.state_name,
            type: _.startCase(ENTITY.CITY.toLowerCase()),
          };
        });

        //@ts-ignore
        return [...citiesArr, ...areasArr];
      } else return [];
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchExactSlug(keyword: string, city?: string, state?: string) {
    try {
      let lowerCasekeyword = _.lowerCase(keyword);
      let lowerCaseCity = _.lowerCase(city);
      let lowerCaseState = _.lowerCase(state);
      if (lowerCasekeyword) {
        let areas: any;
        let cities: any;
        let searchables: any = [];
        if (lowerCaseCity) {
          areas = await this.areaRepo.searchExactAreaByNameAndCity(
            lowerCasekeyword,
            lowerCaseCity
          );
          const areasArr = areas?.map((area: any) => {
            return {
              id: area.id,
              name: area.name,
              slug: `${area.city_slug}/${area.slug}`,
              city_name: area.city_name,
              city_slug: area.city_slug,
              state_name: area.state_name,
              type: _.startCase(ENTITY.AREA.toLowerCase()),
            };
          });
          searchables.push(...areasArr);
        }
        if (lowerCaseState) {
          cities = await this.cityRepo.searchExactCityByNameAndState(
            lowerCasekeyword,
            lowerCaseState
          );
          const citiesArr = cities?.map((city: any) => {
            return {
              id: city.id,
              name: city.name,
              slug: `${city.slug}`,
              city_name: city.name,
              state_name: city.state_name,
              type: _.startCase(ENTITY.CITY.toLowerCase()),
            };
          });
          searchables.push(...citiesArr);
        }

        //@ts-ignore
        return searchables;
      } else return [];
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchSpecializations(keyword: string) {
    try {
      return this.serviceRepo.searchSpecializations(keyword);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async searchCities(keyword: string) {
    try {
      return this.serviceRepo.searchCities(keyword);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async elasticSearch(keyword: string) {
    try {
      keyword = keyword.trim();

      const doctorSearch = (
        await client.search({
          index: "doctors",
          query: {
            query_string: {
              query: `${keyword.toLowerCase()}*`,
              fields: ["name"],
              default_operator: "and",
            },
          },
        })
      ).hits.hits.slice(0, 5);

      const questionSearch = (
        await client.search({
          index: "questions",
          query: {
            query_string: {
              query: `${keyword.toLowerCase()}*`,
              fields: ["title"],
              default_operator: "and",
            },
          },
        })
      ).hits.hits.slice(0, 5);

      const facilitySearch = (
        await client.search({
          index: "facilities",
          query: {
            query_string: {
              query: `${keyword.toLowerCase()}*`,
              fields: ["name"],
              default_operator: "and",
            },
          },
        })
      ).hits.hits.slice(0, 5);

      const serviceSearch = (
        await client.search({
          index: "services",
          query: {
            query_string: {
              query: `${keyword.toLowerCase()}*`,
              fields: ["name"],
              default_operator: "and",
            },
          },
        })
      ).hits.hits.slice(0, 5);

      const specializationSearch = (
        await client.search({
          index: "specializations",
          query: {
            query_string: {
              query: `${keyword.toLowerCase()}*`,
              fields: ["name"],
              default_operator: "and",
            },
          },
        })
      ).hits.hits.slice(0, 5);

      const categorySearch = (
        await client.search({
          index: "categories",
          query: {
            query_string: {
              query: `${keyword.toLowerCase()}*`,
              fields: ["name"],
              default_operator: "and",
            },
          },
        })
      ).hits.hits.slice(0, 5);

      return [
        ...doctorSearch,
        ...questionSearch,
        ...facilitySearch,
        ...serviceSearch,
        ...specializationSearch,
        ...categorySearch,
      ];
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async uploadDataElasticSearch() {
    try {
      let questions: any = await this.questionRepo.getAllQuestions();
      let doctors: any = await this.docrepo.getAllDoctors();
      let facilities: any = await this.facilityRepo.getAllFacilities();
      let services: any = await this.serviceRepo.getAllServices();
      let specializations: any =
        await this.specializationRepo.getAllSpecializations();
      let categories: any = await this.categoryRepo.getAllCategories();

      questions = questions.flatMap((question) => [
        { index: { _index: "questions", _id: question.id } },
        { ...question, type: _.startCase(ENTITY.QUESTION.toLowerCase()) },
      ]);

      doctors = doctors?.flatMap((doctor) => [
        { index: { _index: "doctors", _id: doctor.id } },
        {
          id: doctor.id,
          name: `${doctor.first_name} ${doctor.last_name}`,
          slug: doctor.slug,
          city_name: doctor.city_name,
          type: _.startCase(ENTITY.DOCTOR.toLowerCase()),
        },
      ]);

      facilities = facilities?.flatMap((facility) => [
        { index: { _index: "facilities", _id: facility.id } },
        {
          id: facility.id,
          name: facility.name,
          slug: `/${facility.type.toLowerCase()}/${facility.slug}`,
          city_name: facility.city_name,
          type: _.startCase(ENTITY.FACILITY.toLowerCase()),
          area_name: facility.area_name,
        },
      ]);

      services = services?.flatMap((service) => [
        { index: { _index: "services", _id: service.id } },
        {
          id: service.id,
          name: service.name,
          slug: service.slug,
          type: _.startCase(ENTITY.SERVICE.toLowerCase()),
        },
      ]);

      specializations = specializations?.flatMap((specialization) => [
        { index: { _index: "specializations", _id: specialization.id } },
        {
          id: specialization.id,
          name: specialization.name,
          slug: specialization.slug,
          type: _.startCase(ENTITY.SPECIALIZATION.toLowerCase()),
        },
      ]);

      categories = categories?.flatMap((category) => [
        { index: { _index: "categories", _id: category.id } },
        {
          id: category.id,
          name: category.name,
          slug: category.slug,
          type: _.startCase(ENTITY.CATEGORY.toLowerCase()),
        },
      ]);

      const body = [
        ...questions,
        ...doctors,
        ...facilities,
        ...services,
        ...specializations,
        ...categories,
      ];
      const bulkResponse = await client.bulk({ refresh: true, body });
      if (bulkResponse.errors) {
        return { message: "Error while Uploading!!" };
      }
      return { message: "Successfully uploaded Data!!" };
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }
}
