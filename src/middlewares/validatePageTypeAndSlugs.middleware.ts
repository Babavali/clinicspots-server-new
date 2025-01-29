import _ from "lodash";
import { container } from "../loaders/container";
import { NotFound } from "../exceptions";
import { Slug } from "../entity";
import { GetAreaEntity, GetCategoryEntity } from "../types/GetEntity.type";
class ValidatePageTypeAndSlugs {
  protected slugRepo = container.cradle.slugRepo;

  public async execute(originalUrl: string, slugValues: any, pageRules: any) {
    let validatedResult:
      | {
          pageType: string;
          category: GetCategoryEntity;
          cityStateCountryId: number;
          area: GetAreaEntity;
          specialization: Slug;
          service: Slug;
        }
      | undefined;

    /* Fetch slugs from DB in order */
    if (!_.isEmpty(slugValues)) {
      let slugs: any = [];
      for (const key in slugValues) {
        if (Object.prototype.hasOwnProperty.call(slugValues, key)) {
          const slug = slugValues[key];

          const SlugResponse = await this.slugRepo.getEntityBySlug(slug);
          if (SlugResponse) {
            slugs.push(SlugResponse);
          }
          // else {
          //   throw new NotFound({ message: `${key} slug is wrong` });
          // }
        }
      }

      validatedResult = await this.validateSlugs(originalUrl, pageRules, slugs);
    } else {
      validatedResult = await this.validateSlugs(originalUrl, pageRules);
    }

    if (validatedResult) {
      return validatedResult;
    } else {
      throw new NotFound({ message: "Not Found" });
    }
  }

  protected async validateSlugs(
    originalUrl: string,
    pageRulesObj: any,
    slugs?: string[]
  ) {
    let isValid = false;
    const sluggableTypes = _.map(slugs, "sluggable_type");
    let pageType: string = "";

    for (const PageType in pageRulesObj) {
      const rules = pageRulesObj[PageType];
      if (rules.sluggable_types.length === sluggableTypes.length) {
        /**
         * When no slugs are supposed to be checked, i.e. the url doesn't have slugs.
         * Ex - Hospitals in India page, has url = '/hospitals' which has not slug to be matched.
         */

        if (rules.sluggable_types.length === 0 && sluggableTypes.length === 0) {
          isValid = true;
        } else {
          let i = 0;
          let match = true;
          while (match && i < rules.sluggable_types.length) {
            match = rules.sluggable_types[i] === sluggableTypes[i];
            i++;
          }
          isValid = match;
        }
      }
      if (isValid) {
        pageType = PageType;
        break;
      }
      if (!isValid && pageRulesObj.length === 0) {
        throw new NotFound({ message: "Not Found" });
      }
    }

    if (isValid) {
      const result = await this.validateCallback(
        originalUrl,
        pageRulesObj,
        pageType,
        slugs
      );

      return result;
    } else {
      return;
    }
  }

  protected async validateCallback(
    originalUrl: string,
    pageRulesObj: any,
    pageType: string,
    slugs: string[] | undefined
  ) {
    const Closure = pageRulesObj[pageType]?.callback_validation;

    /**
     * sometimes we don't provide 'callback_validation' function
     * in 'pageRulesObj'
     */
    const Result =
      Closure instanceof Function
        ? await Closure(originalUrl, slugs)
        : { isValid: true };

    let isValid = Result?.isValid;

    if (!isValid) {
      delete pageRulesObj[pageType];
      return await this.validateSlugs(originalUrl, pageRulesObj, slugs);
    } else {
      let result = {
        pageType,
        specialization: Result?.specialization,
        service: Result?.service,
        category: Result?.category,
        cityStateCountryId: Result?.city_state_country?.sluggable_id,
        area: Result?.area,
      };

      return result;
    }
  }
}

export default ValidatePageTypeAndSlugs;
