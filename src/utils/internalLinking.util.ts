import _ from "lodash";
import { container } from "../loaders/container";
import { ENTITY } from "./enums/entity.enum";
import { COUNTRY_NAME } from "./enums/location.enum";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "./enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "./logging.util";
import { EXPIRY } from "./enums/redisExpiry.enum";
class internalLinking {
  protected facilityRepo = container.cradle.facilityRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected countryRepo = container.cradle.countryRepository;
  protected costRepo = container.cradle.costRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepository = container.cradle.leadRepository;
  protected cityRepo = container.cradle.cityRepository;
  protected areaRepo = container.cradle.areaRepo;
  protected specializationRepo = container.cradle.specializationRepo;

  async getCategoryBasedLinks(
    city_state_country: number,
    pageType: string,
    category: {
      id: number;
      name: string;
      slug: string;
    }
  ) {
    try {
      // const cacheResults = await redisClient.get(
      //   `${REDIS_KEYS.CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`
      // );
      // if (cacheResults) {
      //   logCacheHit(ENTITY.CATEGORY, this.getCategoryBasedLinks.name);
      //   return JSON.parse(cacheResults);
      // } else {
      //   logCacheMiss(ENTITY.CATEGORY, this.getCategoryBasedLinks.name);
      let result: LooseObject = {
        label: "Other Searched Category Hospitals",
        links: {},
      };
      if (
        _.toLower(pageType).indexOf(_.toLower(ENTITY.CITY)) > -1 ||
        _.toLower(pageType).indexOf(_.toLower(ENTITY.AREA)) > -1
      ) {
        const cityObj: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.locationRepo.getCityById(city_state_country);

        const countryCategoryIds: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepo.getCountryCategoryIds(cityObj?.id);
        let categoryIds: number[] = [];
        for (const categoryId of countryCategoryIds) {
          if (categoryId?.meta_data?.category?.id)
            categoryIds.push(categoryId?.meta_data?.category?.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];
        categoryIds = categoryIds.filter((item) => {
          return item !== category.id;
        });

        let specIds: number[] = [];
        if (categoryIds && categoryIds.length > 0)
          for (let index = 0; index < categoryIds.length; index++) {
            const element = categoryIds[index];
            if (element !== category?.id) {
              const result =
                await this.categoryRepo.getSpecializationIdsByCategoryId(element);
              if (result) specIds.push(...result);
            }
          }
        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];
        const categoriesArr: {
          name: string;
          slug: string;
        }[] = await this.categoryRepo.getCategoryLinks(
          city_state_country,
          specIds,
          categoryIds
        );

        categoriesArr.forEach((category) => {
          result.links[
            `${category?.name} Hospitals in ${cityObj?.name}`
          ] = `/hospitals/${category.slug}/${cityObj?.slug}`;
        });
      } else if (
        _.toLower(pageType).indexOf(_.toLower(ENTITY.COUNTRY)) > -1 ||
        _.toLower(pageType).indexOf(_.toLower(COUNTRY_NAME.INDIA)) > -1
      ) {
        const country:
          | {
            name: string;
            slug: string;
            id: number;
          }
          | null = await this.countryRepo.getCountryById(
            city_state_country
          );

        if (country) {
          const countryCategoryIds: {
            meta_data: {
              category: {
                id: number;
              };
            };
          }[] = await this.costRepo.getCountryCategoryIds(country?.id);
          let categoryIds: number[] = [];

          for (const categoryId of countryCategoryIds) {
            if (categoryId?.meta_data?.category?.id)
              categoryIds.push(categoryId?.meta_data?.category?.id);
          }
          //remove duplicates from array of category ids
          categoryIds = [...new Set(categoryIds)];
          if (categoryIds && categoryIds?.length > 0) {
            let categories = await this.categoryRepo.getCategoriesByCategoryIds(
              categoryIds
            );

            if (category?.name) {
              categories = categories.filter((item) => {
                return item.id !== category.id;
              });
            }

            categories = categories?.slice(0, 10);

            categories.forEach((category) => {
              result.links[
                `${category?.name} Hospitals in ${country?.name}`
              ] = `/hospitals/${category.slug}/${country?.slug}`;
            });
          }
        }
      } else if (_.toLower(pageType).indexOf(_.toLower(ENTITY.STATE)) > -1) {
        const country: { id: number; name: string; slug: string } =
          await this.locationRepo.getCountryObjFromStateId(city_state_country);

        const countryCategoryIds: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepo.getCountryCategoryIds(country?.id);
        let categoryIds: number[] = [];
        for (const categoryId of countryCategoryIds) {
          if (categoryId?.meta_data?.category?.id)
            categoryIds.push(categoryId?.meta_data?.category?.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];
        if (categoryIds && categoryIds?.length > 0) {
          let categories = await this.categoryRepo.getCategoriesByCategoryIds(
            categoryIds
          );
          if (category?.name) {
            categories = categories.filter((item) => {
              return item.id !== category.id;
            });
          }

          categories = categories?.slice(0, 10);
          categories.forEach((category) => {
            result.links[
              `${category?.name} Hospitals in ${country?.name}`
            ] = `/hospitals/${category.slug}/${country?.slug}`;
          });
        }
      }
      //   await redisClient.set(
      //     `${REDIS_KEYS.CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`,
      //     JSON.stringify(result),
      //     {
      //       EX: EXPIRY.SEVEN_DAYS,
      //     }
      //   );
      return result;
      // }
    } catch (error) {
      throw error;
    }
  }

  // async getSpecializationLinksByLocation(
  //   city_state_country: number,
  //   pageType: string
  // ) {
  //   try {
  //     const cacheResults = await redisClient.get(
  //       `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`
  //     );
  //     if (cacheResults) {
  //       logCacheHit(
  //         ENTITY.SPECIALIZATION,
  //         this.getSpecializationLinksByLocation.name
  //       );
  //       return JSON.parse(cacheResults);
  //     } else {
  //       logCacheMiss(
  //         ENTITY.SPECIALIZATION,
  //         this.getSpecializationLinksByLocation.name
  //       );
  //       let result: {
  //         label: string;
  //         links: LooseObject;
  //       } = {
  //         label: "Other Searched Doctor Specializations",
  //         links: {},
  //       };
  //       if (
  //         _.toLower(pageType).indexOf(_.toLower(ENTITY.CITY)) > -1 ||
  //         _.toLower(pageType).indexOf(_.toLower(ENTITY.AREA)) > -1
  //       ) {
  //         const cityObj: {
  //           id: number;
  //           name: string;
  //           slug: string;
  //         } | null = await this.locationRepo.getCityById(city_state_country);

  //         const countryCategoryIds: {
  //           meta_data: {
  //             category: {
  //               id: number;
  //             };
  //           };
  //         }[] = await this.costRepo.getCountryCategoryIds(cityObj?.country_id);
  //         let categoryIds: number[] = [];
  //         for (const categoryId of countryCategoryIds) {
  //           if (categoryId?.meta_data?.category?.id)
  //             categoryIds.push(categoryId.meta_data.category.id);
  //         }
  //         //remove duplicates from array of category ids
  //         categoryIds = [...new Set(categoryIds)];

  //         let specIds: number[] = [];
  //         for (let index = 0; index < categoryIds.length; index++) {
  //           const element = categoryIds[index];
  //           const result = await this.categoryRepo.getCategorySpecializationIds(
  //             element
  //           );
  //           if (result) {
  //             specIds.push(...result);
  //           }
  //         }
  //         // Remove duplicate specialization ids if present
  //         specIds = [...new Set(specIds)];

  //         const specializations: {
  //           name: string;
  //           slug: string;
  //         }[] =
  //           await this.specializationRepo.getSpecializationLinksByLocationOfProfile(
  //             city_state_country,
  //             specIds
  //           );

  //         specializations.forEach((specialization) => {
  //           result.links[
  //             `${specialization?.name}s in ${cityObj?.city_name}`
  //           ] = `/${specialization.slug}/${cityObj?.slug}`;
  //         });
  //       } else if (
  //         _.toLower(pageType).indexOf(_.toLower(ENTITY.COUNTRY)) > -1 ||
  //         _.toLower(pageType).indexOf(_.toLower(COUNTRY_NAME.INDIA)) > -1
  //       ) {
  //         const countryObj:
  //           | {
  //             id: number;
  //             name: string;
  //             slug: string;
  //           }
  //           | undefined = await this.countryRepo.getCountryById(
  //             city_state_country
  //           );

  //         if (countryObj) {
  //           const countryCategoryIds: {
  //             meta_data: {
  //               category: {
  //                 id: number;
  //               };
  //             };
  //           }[] = await this.costRepo.getCountryCategoryIds(countryObj?.id);
  //           let categoryIds: number[] = [];
  //           for (const categoryId of countryCategoryIds) {
  //             if (categoryId?.meta_data?.category?.id)
  //               categoryIds.push(categoryId.meta_data.category.id);
  //           }
  //           //remove duplicates from array of category ids
  //           categoryIds = [...new Set(categoryIds)];

  //           let specIds: number[] = [];
  //           for (let index = 0; index < categoryIds.length; index++) {
  //             const element = categoryIds[index];
  //             const result =
  //               await this.categoryRepo.getCategorySpecializationIds(element);
  //             if (result) {
  //               specIds.push(...result);
  //             }
  //           }
  //           // Remove duplicate specialization ids if present
  //           specIds = [...new Set(specIds)];
  //           const specializations: {
  //             name: string;
  //             slug: string;
  //           }[] =
  //             await this.specializationRepo.getSpecializationLinksByLocationByCountry(
  //               countryObj?.id,
  //               specIds
  //             );

  //           specializations.forEach((specialization) => {
  //             result.links[
  //               `${specialization?.name}s in ${countryObj?.name}`
  //             ] = `/${specialization.slug}/${countryObj?.slug}`;
  //           });
  //         }
  //       } else if (_.toLower(pageType).indexOf(_.toLower(ENTITY.STATE)) > -1) {
  //         const countryObj: { id: number; name: string; slug: string } =
  //           await this.locationRepo.getCountryObjFromStateId(
  //             city_state_country
  //           );

  //         const countryCategoryIds: {
  //           meta_data: {
  //             category: {
  //               id: number;
  //             };
  //           };
  //         }[] = await this.costRepo.getCountryCategoryIds(countryObj?.id);
  //         let categoryIds: number[] = [];
  //         for (const categoryId of countryCategoryIds) {
  //           if (categoryId?.meta_data?.category?.id)
  //             categoryIds.push(categoryId.meta_data.category.id);
  //         }
  //         //remove duplicates from array of category ids
  //         categoryIds = [...new Set(categoryIds)];

  //         let specIds: number[] = [];
  //         for (let index = 0; index < categoryIds.length; index++) {
  //           const element = categoryIds[index];
  //           const result = await this.categoryRepo.getCategorySpecializationIds(
  //             element
  //           );
  //           if (result) {
  //             specIds.push(...result);
  //           }
  //         }

  //         // Remove duplicate specialization ids if present
  //         specIds = [...new Set(specIds)];
  //         const specializations: {
  //           name: string;
  //           slug: string;
  //         }[] =
  //           await this.specializationRepo.getSpecializationLinksByLocationByCountry(
  //             countryObj?.id,
  //             specIds
  //           );

  //         specializations.forEach((specialization) => {
  //           result.links[
  //             `${specialization?.name}s in ${countryObj?.name}`
  //           ] = `/${specialization.slug}/${countryObj?.slug}`;
  //         });
  //       }
  //       await redisClient.set(
  //         `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`,
  //         JSON.stringify(result),
  //         {
  //           EX: EXPIRY.SEVEN_DAYS,
  //         }
  //       );
  //       return result;
  //     }
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  async getChildCategoryLinks(
    city_state_country: number,
    pageType: string,
    category: {
      id: number;
      name: string;
      slug: string;
    }
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CHILD_CATEGORY_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getChildCategoryLinks.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CATEGORY, this.getChildCategoryLinks.name);
        let result: {
          label: string;
          links: LooseObject;
        } = {
          label: "Related Category Hospitals",
          links: {},
        };
        if (
          _.toLower(pageType).indexOf(_.toLower(ENTITY.COUNTRY)) > -1 ||
          _.toLower(pageType).indexOf(_.toLower(COUNTRY_NAME.INDIA)) > -1
        ) {
          const country:
            | {
              id: number;
              name: string;
              slug: string;
            }
            | null = await this.countryRepo.getCountryById(
              city_state_country
            );
          let categories = await this.categoryRepo.getChildCategories(
            category?.id
          );

          if (category?.name) {
            categories = categories.filter((item) => {
              return item.name !== category.name;
            });
          }

          categories = categories?.slice(0, 10);
          categories.forEach((category) => {
            result.links[
              `${category?.name} Hospitals in ${country?.name}`
            ] = `/hospitals/${category.slug}/${country?.slug}`;
          });
        } else if (_.toLower(pageType).indexOf(_.toLower(ENTITY.CITY)) > -1) {
          let cityObj = await this.locationRepo.getCityById(city_state_country);

          let categories = await this.categoryRepo.getChildCategories(
            category?.id
          );

          if (category?.name) {
            categories = categories.filter((item) => {
              return item.name !== category.name;
            });
          }

          categories = categories?.slice(0, 10);
          categories.forEach((category) => {
            result.links[
              `${category?.name} Hospitals in ${cityObj?.name}`
            ] = `/hospitals/${category.slug}/${cityObj?.slug}`;
          });
        }
        await redisClient.set(
          `${REDIS_KEYS.CHILD_CATEGORY_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }
}

export default internalLinking;
