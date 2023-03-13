import _ from "lodash";
import { container } from "../loaders/container";
import { NotFound } from "../exceptions";
class ValidatePageTypeAndSlugs {
  protected isValid = false;
  protected pageRulesObj: any;
  protected slugValues: any;
  public slugs: any;
  public pageType: string;
  protected originalUrl: string | null;
  protected category: any;
  protected service: any;
  protected specialization: any;
  protected city_state_country: any;
  protected area: any;
  protected validated: Boolean | undefined;

  protected slugRepo = container.cradle.slugRepo;

  public async execute(
    originalUrl: string,
    slugValues: any,
    pageRules: any,
    shouldRetry?: boolean
  ) {
    this.isValid = false;
    this.slugs = [];
    this.originalUrl = null;
    this.pageRulesObj = {};
    if (!shouldRetry) {
      this.originalUrl = originalUrl;
      this.slugValues = slugValues;
      this.pageRulesObj = pageRules;
    }

    /* Fetch slugs from DB in order */
    if (!_.isEmpty(this.slugValues)) {
      let slugs: any = [];
      for (const key in this.slugValues) {
        if (Object.prototype.hasOwnProperty.call(this.slugValues, key)) {
          const slug = this.slugValues[key];

          const SlugResponse = await this.slugRepo.getSlugBySlug(slug);
          if (SlugResponse) {
            slugs.push(SlugResponse);
          } else {
            throw new NotFound({ message: `${key} slug is wrong` });
          }
        }
      }

      const Validated = await this.validateSlugs(slugs);
      this.validated = Validated;
    } else {
      const Validated = await this.validateSlugs();
      this.validated = Validated;
    }

    if (!this.isValid) {
      // return {
      //   pageType: this.pageType,
      //   category: this.category,
      //   city_state_country: this.city_state_country,
      //   area: this.area,
      // };
      this.resetValues();
      throw new NotFound({ message: "Not valid" });
    }

    if (this.validated) {
      const result = {
        service: this?.service,
        specialization: this?.specialization,
        pageType: this.pageType,
        category: this.category,
        city_state_country: this.city_state_country,
        area: this.area,
      };
      this.resetValues();
      return result;
    } else {
      this.resetValues();
      throw new NotFound();
    }
  }

  protected async validateSlugs(slugs?: any) {
    const sluggableTypes = _.map(slugs, "sluggable_type");

    for (const pageType in this.pageRulesObj) {
      const rules = this.pageRulesObj[pageType];

      if (rules.sluggable_types.length === sluggableTypes.length) {
        /**
         * When no slugs are supposed to be checked, i.e. the url doesn't have slugs.
         * Ex - Hospitals in India page, has url = '/hospitals' which has not slug to be matched.
         */

        if (rules.sluggable_types.length === 0 && sluggableTypes.length === 0) {
          this.isValid = true;
        } else {
          let i = 0;
          let match = true;
          while (match && i < rules.sluggable_types.length) {
            match = rules.sluggable_types[i] === sluggableTypes[i];
            i++;
          }
          this.isValid = match;
        }
      }
      if (this.isValid) {
        this.pageType = pageType;
        break;
      }
      if (!this.isValid && this.pageRulesObj.length === 0) {
        throw new NotFound();
      }
    }

    if (this.isValid) {
      await this.validateCallback(slugs);
      return true;
    } else {
      return;
    }
  }

  protected async validateCallback(slugs: any) {
    if (this.isValid) {
      const Closure = this.pageRulesObj[this.pageType]?.callback_validation;

      /**
       * sometimes we don't provide 'callback_validation' function
       * in 'pageRulesObj'
       */
      const Result =
        Closure instanceof Function
          ? await Closure(this.originalUrl, slugs)
          : true;

      this.isValid = Result?.isValid;
      if (!this.isValid) {
        delete this.pageRulesObj[this.pageType];
        await this.validateSlugs(slugs);
      } else {
        this.specialization = Result?.specialization;
        this.service = Result?.service;
        this.category = Result?.category;
        this.city_state_country = Result?.city_state_country?.sluggable_id;
        this.area = Result?.area;
        return true;
      }
    }
  }

  protected resetValues() {
    this.isValid = false;
    this.pageRulesObj = {};
    this.slugValues = null;
    this.slugs = null;
    this.pageType = "";
    this.originalUrl = null;
    this.category = null;
    this.service = null;
    this.specialization = null;
    this.city_state_country = null;
    this.area = null;
    this.validated = false;
  }
}

export default ValidatePageTypeAndSlugs;
