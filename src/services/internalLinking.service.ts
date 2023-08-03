import _ from "lodash";
import { container } from "../loaders/container";
import { ENTITY } from "../utils/enums/entity.enum";
import { COUNTRY_NAME } from "../utils/enums/location.enum";
class InternalLinkingService {
  protected facilityRepo = container.cradle.facilityRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected countryRepo = container.cradle.countryRepository;
  protected costRepo = container.cradle.costRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepository = container.cradle.leadRepository;
  protected cityRepo = container.cradle.cityRepository;
  protected areaRepo = container.cradle.areaRepo;
  async getSpecializationLinksByLocation(
    city_state_country: number,
    pageType: string
  ) {
    try {
      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "Other Searched Doctor Specializations",
        links: {},
      };
      if (
        _.toLower(pageType).indexOf(_.toLower(ENTITY.CITY)) > -1 ||
        _.toLower(pageType).indexOf(_.toLower(ENTITY.AREA)) > -1
      ) {
        const cityObj: {
          country_id: number;
          city_name: string;
          slug: string;
        } = await this.locationRepo.getCityById(city_state_country);

        const costPages: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepo.getCountryCategoryIds(cityObj?.country_id);
        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage.meta_data.category.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];

        let specIds: number[] = [];
        for (let index = 0; index < categoryIds.length; index++) {
          const element = categoryIds[index];
          specIds.push(
            ...(await this.categoryRepo.getCategorySpecializationIds(element))
          );
        }
        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];

        const specializations: {
          name: string;
          slug: string;
        }[] = await this.facilityRepo.getSpecializationLinksByLocationOfProfile(
          city_state_country,
          specIds
        );

        specializations.forEach((specialization) => {
          result.links[
            `${specialization?.name}s in ${cityObj?.city_name}`
          ] = `/${specialization.slug}/${cityObj?.slug}`;
        });
        return result;
      } else if (
        _.toLower(pageType).indexOf(_.toLower(ENTITY.COUNTRY)) > -1 ||
        _.toLower(pageType).indexOf(_.toLower(COUNTRY_NAME.INDIA)) > -1
      ) {
        const countryObj: {
          id: number;
          name: string;
          slug: string;
        } = await this.countryRepo.getCountryById(city_state_country);

        const costPages: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepo.getCountryCategoryIds(countryObj?.id);
        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage.meta_data.category.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];

        let specIds: number[] = [];
        for (let index = 0; index < categoryIds.length; index++) {
          const element = categoryIds[index];
          specIds.push(
            ...(await this.categoryRepo.getCategorySpecializationIds(element))
          );
        }
        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];
        const specializations: {
          name: string;
          slug: string;
        }[] =
          await this.facilityRepo.getSpecializationLinksByLocationOnCountryBasis(
            countryObj?.id,
            specIds
          );

        specializations.forEach((specialization) => {
          result.links[
            `${specialization?.name}s in ${countryObj?.name}`
          ] = `/${specialization.slug}/${countryObj?.slug}`;
        });
        return result;
      } else if (_.toLower(pageType).indexOf(_.toLower(ENTITY.STATE)) > -1) {
        const countryObj: { id: number; name: string; slug: string } =
          await this.locationRepo.getCountryObjFromStateId(city_state_country);

        const costPages: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepo.getCountryCategoryIds(countryObj?.id);
        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage.meta_data.category.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];

        let specIds: number[] = [];
        for (let index = 0; index < categoryIds.length; index++) {
          const element = categoryIds[index];
          specIds.push(
            ...(await this.categoryRepo.getCategorySpecializationIds(element))
          );
        }

        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];
        const specializations: {
          name: string;
          slug: string;
        }[] =
          await this.facilityRepo.getSpecializationLinksByLocationOnCountryBasis(
            countryObj?.id,
            specIds
          );

        specializations.forEach((specialization) => {
          result.links[
            `${specialization?.name}s in ${countryObj?.name}`
          ] = `/${specialization.slug}/${countryObj?.slug}`;
        });
        return result;
      }
    } catch (error) {
      throw error;
    }
  }
}

export default InternalLinkingService;
