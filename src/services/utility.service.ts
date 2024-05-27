import _ from "lodash";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import axios from "axios";
import config from "../config";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { redisClient } from "../loaders/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import ForgotPasswordEvent from "../events/EmailEvent";
import path from "path";
import { readHTML } from "../utils/readHtml";
import Handlebars from "handlebars";
import {
  DOCTOR_LISTING_TYPE,
  FACILITY_LISTING_TYPE,
} from "../utils/listingType.util";
import {
  GetCategoryEntity,
  GetServiceEntity,
  GetSlugEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
import {
  validationRulesDoctorListing,
  validationRulesFacilityListing,
} from "../utils/validationRules";
import { FilteringObj } from "../utils/type";
import { ENTITY } from "../utils/enums/entity.enum";
import { generateAnswer } from "../utils/scripts/generateAnswer";
import { Rating } from "../utils/enums/rating.enum";
import BadRequestException from "../exceptions/badRequest.exception";
import translate from "@iamtraction/google-translate";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";

export default class UtilityService {
  protected utilityRepository = container.cradle.utilityRepository;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected slugRepo = container.cradle.slugRepo;
  protected specializationRepo = container.cradle.specializationRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected areaRepo = container.cradle.areaRepo;
  protected leadRepo = container.cradle.leadRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected facilityRepo = container.cradle.facilityRepo;

  async addReview(slug: string, body) {
    try {
      return await axios.put(
        `${config.review_microservice_base_url}/api/site/review/${slug}`,
        body
      );
    } catch (error) {
      throw error;
    }
  }

  async generateReviewUsingGPT(slug: string, body: any) {
    try {
      return await axios.post(
        `${config.review_microservice_base_url}/api/site/review/generate-review/${slug}`,
        body
      );
    } catch (error) {
      throw error;
    }
  }

  async addClick(body: {
    entity_id: number;
    entity_type: string;
    city: string;
    url: string;
    button_type: string;
    city_id?: number;
  }) {
    try {
      return await this.utilityRepository.addClick(body);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async sendWhatsappTemplateMessage(body: { phone: string }) {
    try {
      const requestBody = {
        messaging_product: "whatsapp",
        to: body?.phone, // Replace with the recipient's phone number
        type: "template",
        template: {
          name: config.whatsapp.template,
          language: {
            code: "en",
          },
          components: [
            // {
            // type: "body",
            // parameters: [
            //   {
            //     type: "text",
            //     text: "Visit Website",
            //   },
            // ],
            // },
            // {
            //   type: "button",
            //   sub_type: "url",
            //   index: 0,
            //   parameters: [
            //     {
            //       type: "text",
            //       text: "Visit Website",
            //     },
            //   ],
            // },
          ],
        },
      };

      await axios.post(
        `https://graph.facebook.com/v18.0/${config.whatsapp.phone_number_id}/messages`,
        requestBody,
        {
          headers: {
            Authorization: `Bearer ${config.whatsapp.access_token}`,
            "Content-Type": "application/json",
          },
        }
      );
    } catch (error) {
      throw error;
    }
  }

  async getFacilityLeadDistribution(
    facilityKey: string,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const facility = await this.facilityRepo.getFacilityByUUIDKey(
        facilityKey
      );

      const facilityListedUrls = await this.facilityRepo.getFacilityListedUrls(
        facility.facility_id
      );

      let leads: any;

      if (facilityListedUrls?.url && facilityListedUrls?.url?.length > 0) {
        const facilityUrls = facilityListedUrls.url.map((url) => {
          return url;
        });

        leads = await this.getFacilityLeads(
          facilityUrls,
          filteringObj,
          facility
        );
        leads.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        const pageMetaDto = new PageMetaDto({
          total: leads.length,
          pageOptionsDto,
        });
        leads = leads.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto.perPage
        );
        leads = new PageDto(leads, pageMetaDto);
      }
      return {
        ...leads,
        leads_count: leads.data.length,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async sendEmail(body: { email: string }) {
    try {
      const htmlTemplate = readHTML(
        path.join(
          __dirname,
          "..",
          "utils",
          "emails",
          "clinicspots_question.html"
        )
      );
      const PATIENT_NAME = `User`;

      const handlebarsTemplate = Handlebars.compile(htmlTemplate);
      const replacements = { PATIENT_NAME };
      const html = handlebarsTemplate(replacements);

      const emailDetails = {
        from: `Clinicspots Support Team <${config.email.username}>`,
        to: body?.email,
        subject: "Thank you for asking your question",
        html,
      };

      new ForgotPasswordEvent(emailDetails);
    } catch (err: any) {
      throw err;
    }
  }

  async getDoctorLeads(
    urls: string[],
    filteringObj?: FilteringObj,
    doctorObj?
  ) {
    try {
      const leads: any = [];
      let newUrls: string[] = [];
      let categoryIds: (number | undefined)[] = [];
      let isAreaPage: number = 0;
      urls = urls.filter((url) => {
        return url.indexOf("-redirected") === -1;
      });
      newUrls.push(`/${doctorObj?.slug}`);

      for (const url of urls) {
        newUrls.push(url);
        //Reduce the url into objects containing slug objects
        const segments: string[] = url.replace(/^\/|\/$/g, "").split("/");
        let slug: GetSlugEntity[] = [];
        for (const segment of segments) {
          slug.push(await this.slugRepo.getEntityBySlug(segment));
        }
        let parseUrl = slug;
        parseUrl = parseUrl.filter((item) => item !== null);

        // Make params object from the url
        const resultObject = parseUrl?.reduce((result: any, item: any) => {
          if (
            item?.sluggable_type ===
              _.startCase(ENTITY.SPECIALIZATION.toLowerCase()) ||
            item?.sluggable_type === _.startCase(ENTITY.SERVICE.toLowerCase())
          ) {
            result.specialization_or_service = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.CITY.toLowerCase()) ||
            item.sluggable_type === _.startCase(ENTITY.COUNTRY.toLowerCase())
          ) {
            result.country_or_city = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.AREA.toLowerCase())
          ) {
            result.area = item.slug;
          }
          return result;
        }, {});

        const { pageType, specialization, service } =
          await this.validatePageSlugs.execute(
            url,
            resultObject,
            validationRulesDoctorListing()
          );

        const categories = specialization
          ? await this.specializationRepo.getCategoriesBySpecializationId(
              specialization?.sluggable_id
            )
          : await this.serviceRepo.getCategoriesByServiceId(
              service?.sluggable_id
            );

        if (categories.length > 0) {
          const hospitalListingUrls = categories.map((category) => {
            return `/hospitals/${category?.slug}/${doctorObj?.city_slug}`;
          });

          newUrls.push(...hospitalListingUrls);
        }

        categoryIds = categories.map((category) => {
          return category?.id;
        });

        //* If area page then append nearby areas to the urls to find the leads
        if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          ].includes(pageType)
        ) {
          isAreaPage = 1;
          const areaSlugObject = parseUrl?.find(
            (segment) => segment?.sluggable_type === "Area"
          );

          const nearByAreas = await this.areaRepo.getNearByAreas(
            areaSlugObject?.sluggable_id
          );
          if (nearByAreas && nearByAreas?.length > 0) {
            // // Function to construct a URL from the given segments
            const constructNearbyAreaUrls = (
              segments: Array<{ sluggable_type: string; slug: string }>
            ): string => {
              return `/${segments.map((segment) => segment.slug).join("/")}`;
            };
            // Create new URLs with nearby area slugs
            const nearByAreaUrls = nearByAreas.map((areaObject) => {
              const Areas = [
                //@ts-ignore
                ...parseUrl?.filter(
                  (segment) => segment?.sluggable_type !== "Area"
                ),
                areaObject,
              ];
              //@ts-ignore
              return constructNearbyAreaUrls(Areas);
            });
            newUrls.push(...nearByAreaUrls);
            const constructOnlyCityAndAreaUrl = (
              segments: GetSlugEntity[] | undefined
            ): string => {
              // Filter out segments other than City and Area
              const citySegment = segments?.find(
                (segment) => segment?.sluggable_type === "City"
              );
              const areaSegment = segments?.find(
                (segment) => segment?.sluggable_type === "Area"
              );
              // Ensure both City and Area segments are present
              return citySegment && areaSegment
                ? `/${citySegment.slug}/${areaSegment.slug}`
                : "";
            };
            const constructNearbyAreaUrl = (parentUrl, areaObject) => {
              return `/${parentUrl}/${areaObject?.slug}`;
            };
            const cityAndNearByAreaUrls = nearByAreas.map((areaObject) =>
              constructNearbyAreaUrl(
                parseUrl?.find((url) => {
                  return url?.sluggable_type === "City";
                })?.slug,
                areaObject
              )
            );
            if (categoryIds.length > 0) {
              const categoryIdsAndAreaOrCityUrlLeads =
                await this.leadRepo.getLeadsByUrlAndCategoryIds(
                  [
                    ...cityAndNearByAreaUrls,
                    constructOnlyCityAndAreaUrl(parseUrl),
                  ],
                  categoryIds,
                  filteringObj
                );
              //@ts-ignore
              leads.push(...categoryIdsAndAreaOrCityUrlLeads);
            }
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            const cityUrl = `/${
              parseUrl?.filter((url) => {
                return url?.sluggable_type === "City";
              })[0]?.slug
            }`;
            const categoryIdsAndAreaOrCityUrlLeads =
              await this.leadRepo.getLeadsByUrlAndCategoryIds(
                [cityUrl],
                categoryIds,
                filteringObj
              );
            //@ts-ignore
            leads.push(...categoryIdsAndAreaOrCityUrlLeads);
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            const topCities = [`/${doctorObj?.city_slug}`] || [];
            const categoryIdsAndAreaOrCityUrlLeads =
              await this.leadRepo.getLeadsByUrlAndCategoryIds(
                topCities,
                categoryIds,
                filteringObj
              );
            //@ts-ignore
            leads.push(...categoryIdsAndAreaOrCityUrlLeads);
          }
        }
      }

      newUrls = [...new Set(newUrls)];
      newUrls.push(`/${doctorObj?.slug}`);

      const urlLeads: any = await this.leadRepo.getLeadsByUrls(
        newUrls,
        isAreaPage,
        filteringObj
      );
      leads.push(...urlLeads);
      const uniqueLeadsSet = new Set(leads.map((entry) => entry.id));

      return Array.from(uniqueLeadsSet).map((id) =>
        leads.find((lead: { id: number }) => lead.id === id)
      );
    } catch (err: any) {
      throw err;
    }
  }

  async getFacilityLeads(
    urls: string[],
    filteringObj?: FilteringObj,
    facilityObj?
  ) {
    try {
      const leads: any = [];
      let newUrls: string[] = [];
      let categoryIds: (number | undefined)[] = [];
      let isAreaPage: number = 0;
      urls = urls.filter((url) => {
        return url.indexOf("-redirected") === -1;
      });
      // Remove route /hospital
      urls = urls.filter((path) => path !== "/hospital");
      newUrls.push(`/${facilityObj?.slug}`);

      for (const url of urls) {
        newUrls.push(url);
        //Reduce the url into objects containing slug objects
        const segments: string[] = url.replace(/^\/|\/$/g, "").split("/");
        let slug: GetSlugEntity[] = [];
        for (const segment of segments) {
          slug.push(await this.slugRepo.getEntityBySlug(segment));
        }
        let parseUrl = slug;
        parseUrl = parseUrl.filter((item) => item !== null);

        // Make params object from the url
        const resultObject = parseUrl?.reduce((result: any, item: any) => {
          if (
            item?.sluggable_type === _.startCase(ENTITY.CATEGORY.toLowerCase())
          ) {
            result.category = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.CITY.toLowerCase()) ||
            item.sluggable_type === _.startCase(ENTITY.COUNTRY.toLowerCase()) ||
            item.sluggable_type === _.startCase(ENTITY.STATE.toLowerCase())
          ) {
            result.cityStateCountryId = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.AREA.toLowerCase())
          ) {
            result.area = item.slug;
          }
          return result;
        }, {});

        const { pageType, category } = await this.validatePageSlugs.execute(
          url,
          resultObject,
          validationRulesFacilityListing()
        );

        let categories: {
          id: number;
          slug: string;
          name: string;
        }[] = [];
        categories.push(
          //@ts-ignore
          await this.categoryRepo.getParentCategoryByCategoryId(category?.id),
          ...(await this.categoryRepo.getChildCategories(category?.id))
        );

        categories = categories.filter((item) => item !== null);

        categoryIds = categories.map((category) => {
          return category?.id;
        });

        //* If area page then append nearby areas to the urls to find the leads
        if (
          [
            FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          isAreaPage = 1;
          const areaSlugObject = parseUrl?.find(
            (segment) => segment?.sluggable_type === "Area"
          );

          const nearByAreas = await this.areaRepo.getNearByAreas(
            areaSlugObject?.sluggable_id
          );

          // // Function to construct a URL from the given segments
          const constructNearbyAreaUrls = (
            segments: Array<{ sluggable_type: string; slug: string }>
          ): string => {
            return `/${segments.map((segment) => segment.slug).join("/")}`;
          };

          // Create new URLs with nearby area slugs
          const nearByAreaUrls = nearByAreas.map((areaObject) => {
            const Areas = [
              //@ts-ignore
              ...parseUrl?.filter(
                (segment) => segment?.sluggable_type !== "Area"
              ),
              areaObject,
            ];
            //@ts-ignore
            return constructNearbyAreaUrls(Areas);
          });

          newUrls.push(...nearByAreaUrls);

          // const constructOnlyCityAndAreaUrl = (
          //   segments: GetSlugEntity[] | undefined
          // ): string => {
          //   // Filter out segments other than City and Area
          //   const citySegment = segments?.find(
          //     (segment) => segment?.sluggable_type === "City"
          //   );
          //   const areaSegment = segments?.find(
          //     (segment) => segment?.sluggable_type === "Area"
          //   );

          //   // Ensure both City and Area segments are present
          //   return citySegment && areaSegment
          //     ? `/${citySegment.slug}/${areaSegment.slug}`
          //     : "";
          // };
          // const constructNearbyAreaUrl = (parentUrl, areaObject) => {
          //   return `/${parentUrl}/${areaObject?.slug}`;
          // };

          // const cityAndNearByAreaUrls = nearByAreas.map((areaObject) =>
          //   constructNearbyAreaUrl(
          //     parseUrl?.find((url) => {
          //       return url?.sluggable_type === "City";
          //     })?.slug,
          //     areaObject
          //   )
          // );

          // if (categoryIds.length > 0) {
          //   const categoryIdsAndAreaOrCityUrlLeads =
          //     await this.leadRepo.getLeadsByUrlAndCategoryIds(
          //       [
          //         ...cityAndNearByAreaUrls,
          //         constructOnlyCityAndAreaUrl(parseUrl),
          //       ],
          //       categoryIds,
          //       filteringObj
          //     );
          //   //@ts-ignore
          //   leads.push(...categoryIdsAndAreaOrCityUrlLeads);
          // }
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            // const cityUrl = `/${
            //   parseUrl?.filter((url) => {
            //     return url?.sluggable_type === "City";
            //   })[0]?.slug
            // }`;

            // const categoryIdsAndAreaOrCityUrlLeads =
            //   await this.leadRepo.getLeadsByUrlAndCategoryIds(
            //     [cityUrl],
            //     categoryIds,
            //     filteringObj
            //   );
            // //@ts-ignore
            // leads.push(...categoryIdsAndAreaOrCityUrlLeads);

            const citySegment = parseUrl?.find(
              (segment) => segment?.sluggable_type === "City"
            );

            const hospitalListingUrls = categories.map((category) => {
              return `/${category?.slug}/${citySegment?.slug}`;
            });

            newUrls.push(...hospitalListingUrls);
          }
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            const countrySegment = parseUrl?.find(
              (segment) => segment?.sluggable_type === "Country"
            );

            const hospitalListingUrls = categories.map((category) => {
              return `/${category?.slug}/${countrySegment?.slug}`;
            });

            newUrls.push(
              ...hospitalListingUrls,
              `/hospitals/${countrySegment?.slug}`
            );
          }
        }
      }

      newUrls = [...new Set(newUrls)];

      const urlLeads: any = await this.leadRepo.getLeadsByUrls(
        newUrls,
        isAreaPage,
        filteringObj
      );
      leads.push(...urlLeads);

      const uniqueLeadsSet = new Set(leads.map((entry) => entry.id));

      return Array.from(uniqueLeadsSet).map((id) =>
        leads.find((lead: { id: number }) => lead.id === id)
      );
    } catch (err: any) {
      throw err;
    }
  }

  async getEntity(
    category: GetCategoryEntity,
    spec: GetSpecEntity,
    service: GetServiceEntity
  ) {
    try {
      let categoryObj;
      let type;
      let specializationObj;
      let serviceObj;
      if (category) {
        type = ENTITY.CATEGORY;
        categoryObj = await this.categoryRepo.getCategoryById(category?.id);
      } else if (spec) {
        categoryObj = (
          await this.specializationRepo.getCategoriesBySpecializationId(spec.id)
        )?.[0];
        type = ENTITY.SPECIALIZATION;
        specializationObj = await this.specializationRepo.getSpecializationById(
          spec.id
        );
      } else if (service) {
        categoryObj = (
          await this.serviceRepo.getCategoriesByServiceId(service.id)
        )?.[0];
        type = ENTITY.SERVICE;
        serviceObj = await this.serviceRepo.getServiceById(service.id);
      }

      return {
        name:
          categoryObj?.name ||
          specializationObj?.name ||
          serviceObj?.name ||
          null,
        entityType: type?.toLowerCase() || null,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async updateViewCountInRedisCache(
    entityId: number,
    entityType: string,
    viewType: string,
    xPublicUrl: string
  ) {
    try {
      xPublicUrl = xPublicUrl.replace(/\?.*$/, "");
      // const viewCount = await this.utilityRepository.getViewCount(
      //   entityId,
      //   entityType,
      //   viewType,
      //   null,
      //   xPublicUrl
      // );

      // Incerment the view count in redis and update the same in db using cron job
      const viewCacheKey = `${REDIS_KEYS.PROFILE_VIEWS}:${ASSISTED_KEYS.ENTITY_ID}#${entityId}:${ASSISTED_KEYS.ENTITY_TYPE}#${entityType}:${ASSISTED_KEYS.VIEW_TYPE}#${viewType}:${ASSISTED_KEYS.X_PUBLIC_URL}#${xPublicUrl}`;

      let currentViewCount = parseInt(
        (await redisClient.get(viewCacheKey)) || "0",
        10
      );

      currentViewCount++;

      await redisClient.set(viewCacheKey, JSON.stringify(currentViewCount), {
        EX: EXPIRY.TWO_DAYS,
      });
    } catch (err) {
      throw err;
    }
  }

  parseJSONFields(obj) {
    for (const key in obj) {
      if (typeof obj[key] === "string") {
        try {
          obj[key] = JSON.parse(obj[key]);
        } catch (error) {
          // Do nothing if parsing fails
        }
      }
    }
  }

  async generateAnswer(question) {
    try {
      return await generateAnswer(question);
    } catch (err: any) {
      throw err;
    }
  }

  async getAllPagesUrls() {
    try {
      const urls = await this.utilityRepository.getAllPagesUrls();
      return urls?.map((url) => url.url);
    } catch (err: any) {
      throw err;
    }
  }

  async getLocationFromCoordinates(latitude: string, longitudet: string) {
    try {
      return await this.utilityRepository.getLocationFromCoordinates(
        latitude,
        longitudet
      );
    } catch (err: any) {
      throw err;
    }
  }

  async voteAnswer(answerId: number, type: string) {
    try {
      if (type === Rating.UPVOTE || type === Rating.DOWNVOTE)
        await this.utilityRepository.voteAnswer(answerId, type);
      else {
        throw new BadRequestException({ message: "Invalid Reaction Type" });
      }
      return true;
    } catch (err: any) {
      throw err;
    }
  }

  async translate(body) {
    try {
      //Translate text parts
      if (!Array.isArray(body.body)) {
        const translatedText = await translate(body.body, {
          to: body.code,
        });
        return translatedText.text;
      }
      const translatedParts = await Promise.all(
        body.body.map(async (part) => {
          if (part.startsWith("<") || part.includes("https")) {
            // Preserve HTML tags
            return part;
          } else {
            // Translate text
            const translatedText = await translate(part, { to: body.code });
            return translatedText.text;
          }
        })
      );

      //Join translated parts back into HTML
      const translatedHTML = translatedParts.join("");
      return translatedHTML;
    } catch (error) {
      throw error;
    }
  }

  async verifyUser(userId: number) {
    try {
      return (await this.utilityRepository.verifyUser(userId))?.affected === 1
        ? "Verified"
        : "Already Verified";
    } catch (err: any) {
      throw err;
    }
  }
}
