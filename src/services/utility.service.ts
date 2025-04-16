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
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { sendRedisResponse } from "../utils/index.util";
import { NotFound } from "../exceptions";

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
  protected cityRepo = container.cradle.cityRepository;

  async getFacilitySlots(facilityId, docId) {
    try {
      const docVisits = await this.utilityRepository.getDoctorVisits(
        docId,
        facilityId
      );
      let dayWiseSplit = {};
      if (docVisits.visiting_hours?.display) {
        const display = docVisits.visiting_hours.display;
        const daysMapping = {
          Mon: "Monday",
          Tue: "Tuesday",
          Wed: "Wednesday",
          Thu: "Thursday",
          Fri: "Friday",
          Sat: "Saturday",
          Sun: "Sunday",
        };
        for (const key in display) {
          if (display.hasOwnProperty(key)) {
            const [days, time] = [key, display[key]];
            const splittedTime: any[] = [];
            time.forEach((range) => {
              const [start, end] = range.split(" - ");
              let current = parseTime(start);
              const endTime = parseTime(end);

              while (current <= endTime) {
                splittedTime.push(`${formatTime(current)}`);
                current = new Date(current.getTime() + 30 * 60000);
              }
            });

            function parseTime(timeStr) {
              timeStr = timeStr.toLowerCase();
              const period = timeStr.slice(-2);
              // Extract time without the period
              let time = timeStr.slice(0, -2);
              let [hours, minutes] = time.split(":").map(Number);

              if (period === "pm" && hours !== 12) hours += 12;
              if (period === "am" && hours === 12) hours = 0;
              minutes = minutes || 0;

              const date = new Date();
              date.setHours(hours, minutes, 0, 0);

              return date;
            }

            function formatTime(date) {
              let hours = date.getHours();
              let minutes = date.getMinutes();
              const period = hours >= 12 ? "pm" : "am";

              hours = hours % 12 || 12;
              minutes = minutes < 10 ? "0" + minutes : minutes;

              return `${hours}:${minutes} ${period}`;
            }

            // Split days by the hyphen to handle ranges (e.g., Mon-Sat)
            const [startDay, endDay] = days.split("-");

            // If there's no endDay, it means the schedule is for a single day
            if (!endDay) {
              dayWiseSplit[daysMapping[startDay]] = splittedTime;
            } else {
              let recording = false;
              for (const day in daysMapping) {
                if (day === startDay) {
                  recording = true;
                }
                if (recording) {
                  dayWiseSplit[daysMapping[day]] = splittedTime;
                }
                if (day === endDay) {
                  recording = false;
                }
              }
            }
          }
        }

        function reorderDays(dayWiseSplit) {
          let count = 0;
          const daysOfWeek = [
            "Sunday",
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
          ];
          const today = new Date();

          const orderedDays = [
            ...daysOfWeek.slice(today.getDay()),
            ...daysOfWeek.slice(0, today.getDay()),
          ];

          const reorderedSplit = {};
          orderedDays.forEach((day) => {
            if (dayWiseSplit[day] && count < 6) {
              const date = getNextDate(day);
              reorderedSplit[date] = dayWiseSplit[day];
              count++;
            }
          });

          return reorderedSplit;
        }

        function getNextDate(dayOfWeek) {
          const daysOfWeek = [
            "Sunday",
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
          ];
          const resultDate = new Date();
          const today = resultDate.getDay();
          const targetDay = daysOfWeek.indexOf(dayOfWeek);
          const dayDifference = (targetDay - today + 7) % 7;
          resultDate.setDate(resultDate.getDate() + dayDifference);
          return resultDate.toISOString().split("T")[0]; // Format: YYYY-MM-DD
        }

        dayWiseSplit = reorderDays(dayWiseSplit);
      }
      return dayWiseSplit;
    } catch (err: any) {
      throw err;
    }
  }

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
        to: body.phone, // Recipient's phone number in international format
        type: "template",
        template: {
          name: "clinicspots_ask_question_new", // Your template name
          language: {
            code: "en", // Language code as defined in the template
          },
          components: [
            {
              type: "header", // Include the header component for the image
              parameters: [
                {
                  type: "image",
                  image: {
                    link: "https://images.clinicspots.com/2582aa3d-5e74-4a03-b2d9-b21bbc52555c.png", // Replace with the URL of your image
                  },
                },
              ],
            },
          ], // No additional components required for pre-configured buttons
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

      // console.log("Message sent successfully!");
    } catch (error: any) {
      console.error(
        "Error sending WhatsApp message:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  async sendCustomWhatsappMessage(body: {
    phone: string;
    templateName: string;
    languageCode: string;
    components: any[];
  }) {
    try {
      const requestBody = {
        messaging_product: "whatsapp",
        to: body.phone,
        type: "template",
        template: {
          name: body.templateName,
          language: {
            code: body.languageCode || "en",
          },
          components: body.components,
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
  
      // console.log("Custom WhatsApp message sent successfully!");
      return { message: "Message sent successfully" };
    } catch (error: any) {
      console.error(
        "Error sending custom WhatsApp message:",
        error.response?.data || error.message
      );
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

  async getOrganizationLeadDistribution(
    orgKey: string,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const organization =
        await this.utilityRepository.getOrganizationIdByUUIDKey(orgKey);

      if (!organization) {
        throw new Error("Organization not found");
      }
      let leads: any = [];

      if (filteringObj.doctor_id) {
        const doctorWidgetKey =
          await this.utilityRepository.getDoctorUUIDKeyById(
            filteringObj.doctor_id
          );

        const doctorLeads = await this.getDoctorLeadDistribution(
          doctorWidgetKey.widgetKey,
          filteringObj,
          pageOptionsDto
        );

        if (!doctorLeads) {
          const pageMetaDto = new PageMetaDto({
            total: leads.length,
            pageOptionsDto,
          });
          leads = new PageDto(leads, pageMetaDto);
          return leads;
        }
        return doctorLeads;
      }

      const allOrganizationFacilities =
        await this.facilityRepo.getAllFacilitiesByOrganisationId(
          organization.id,
          filteringObj.facility_id
        );

      const uniqueFacilities = allOrganizationFacilities.map((item) => ({
        ...item,
        facilities: item.facilities.filter(
          (facility, index, self) =>
            index === self.findIndex((f) => f.id === facility.id)
        ),
      }));

      for (let index = 0; index < uniqueFacilities.length; index++) {
        const facility = uniqueFacilities[index].facilities[0];
        const doctors = uniqueFacilities[index].doctors;

        const facilityListedUrls =
          await this.facilityRepo.getFacilityListedUrls(facility.id);

        if (facilityListedUrls?.url && facilityListedUrls?.url?.length > 0) {
          const facilityUrls = facilityListedUrls.url.map((url) => {
            return url;
          });

          leads = await this.getFacilityLeads(
            facilityUrls,
            filteringObj,
            facility
          );
        }
        if (doctors && doctors.length > 0) {
          for (let i = 0; i < doctors.length; i++) {
            leads.push(
              this.getDoctorLeadDistribution(
                doctors[i].widget_key,
                filteringObj,
                undefined
              )
            );
          }
        }
      }
      leads = await Promise.all(leads);

      leads = _.uniqBy(
        _.flatten(leads).filter((lead) => lead != null),
        "id"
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
      return leads;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorLeadDistribution(
    doctorKey: string,
    filteringObj: FilteringObj | undefined,
    pageOptionsDto: PageOptionsDto | undefined
  ) {
    try {
      const doctor = await this.utilityRepository.getDoctorByUUIDKey(doctorKey);

      const doctorListedUrls = await this.utilityRepository.getDoctorListedUrls(
        doctor.doctor_id
      );

      let leads: any;

      if (doctorListedUrls?.url && doctorListedUrls?.url?.length > 0) {
        const doctorUrls = doctorListedUrls.url;
        leads = await this.getDoctorLeads(
          doctorUrls,
          filteringObj,
          doctor,
          pageOptionsDto
        );
      }
      return leads;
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
    doctorObj?,
    pageOptionsDto?: PageOptionsDto
  ) {
    try {
      //const leads: any = [];
      let newUrls: string[] = [];
      let categoryIds: (number | undefined)[] = [];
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
          const areaSlugObject = parseUrl?.find(
            (segment) => segment?.sluggable_type === "Area"
          );

          const nearByAreas = await this.areaRepo.getNearByAreas(
            areaSlugObject?.sluggable_id
          );

          const constructNearbyAreaUrl = (parentUrl, areaObject) => {
            return `${parentUrl}/${areaObject?.slug}`;
          };

          const cityAndNearByAreaUrls = nearByAreas.map((areaObject) =>
            constructNearbyAreaUrl(
              parseUrl?.find((url) => {
                return url?.sluggable_type === "City";
              })?.slug,
              areaObject
            )
          );

          if (categoryIds) {
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );

              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];

            const allPairs: any = [];
            specializationsAndServices.forEach((specialty) => {
              cityAndNearByAreaUrls.forEach((city) => {
                allPairs.push(`/${specialty?.slug}/${city}`);
              });
            });
            newUrls.push(url, ...allPairs);
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds) {
            const cityUrl = `${
              parseUrl?.filter((url) => {
                return url?.sluggable_type === "City";
              })[0]?.slug
            }`;
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );
              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];
            const specServicesUrls = specializationsAndServices.map(
              (entity) => {
                return `/${entity?.slug}/${cityUrl}`;
              }
            );
            newUrls.push(...specServicesUrls);
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds) {
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );

              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];

            const allPairs: any = [];
            specializationsAndServices.forEach((specialty) => {
              allPairs.push(`/${specialty?.slug}/india`);
            });
            newUrls.push(...allPairs);
          }
        }
      }

      newUrls.push(`/${doctorObj?.slug}`);
      newUrls = [...new Set(newUrls)];

      const urlLeads: any = await this.leadRepo.getLeadsByUrls(
        newUrls,
        pageOptionsDto,
        filteringObj,
        doctorObj?.doctor_full_name
      );
      //leads.push(...urlLeads);

      // Use a Map to ensure unique leads by id and to store the latest created_at date for each id
      // const leadsMap: Map<number, any> = new Map();
      // for (const lead of leads) {
      //   if (
      //     !leadsMap.has(lead.id) ||
      //     new Date(lead.created_at) > new Date(leadsMap.get(lead.id).created_at)
      //   ) {
      //     leadsMap.set(lead.id, lead);
      //   }
      // }

      // Convert the Map to an array and sort by created_at in descending order
      // const sortedUniqueLeads = Array.from(leadsMap.values()).sort(
      //   (a, b) =>
      //     new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      // );
      return urlLeads;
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
      //const leads: any = [];
      let newUrls: string[] = [];
      let categoryIds: (number | undefined)[] = [];
      //let isAreaPage: number = 0;
      urls = urls.filter((url) => {
        return url.indexOf("-redirected") === -1;
      });
      // Remove route /hospital
      urls = urls.filter((path) => path !== "/hospital");
      newUrls.push(`/${facilityObj?.slug}`);
      const facilitySpecializations =
        await this.facilityRepo.getSpecializationsOfFacilityByFacilityId(
          facilityObj?.facility_id
        );

      const facilityServices =
        await this.facilityRepo.getServicesOfFacilityByFacilityId(
          facilityObj?.facility_id
        );

      const categories =
        facilitySpecializations.length > 0
          ? await Promise.all(
              facilitySpecializations.map(async (specialization) => {
                return this.specializationRepo.getCategoriesBySpecializationId(
                  specialization?.id
                );
              })
            )
          : await Promise.all(
              facilityServices.map(async (service) => {
                return this.serviceRepo.getCategoriesByServiceId(service?.id);
              })
            );
      categoryIds = categories.flatMap((subArray) =>
        subArray.map((item) => item.id)
      );

      categoryIds = [...new Set(categoryIds)];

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

        categoryIds.push(
          ...categories.map((category) => {
            return category?.id;
          })
        );

        //* If area page then append nearby areas to the urls to find the leads
        if (
          [
            FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          const areaSlugObject = parseUrl?.find(
            (segment) => segment?.sluggable_type === "Area"
          );

          const nearByAreas = await this.areaRepo.getNearByAreas(
            areaSlugObject?.sluggable_id
          );

          const constructNearbyAreaUrl = (parentUrl, areaObject) => {
            return `${parentUrl}/${areaObject?.slug}`;
          };

          const cityAndNearByAreaUrls = nearByAreas.map((areaObject) =>
            constructNearbyAreaUrl(
              parseUrl?.find((url) => {
                return url?.sluggable_type === "City";
              })?.slug,
              areaObject
            )
          );

          if (categoryIds) {
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );

              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];

            const allPairs: any = [];
            specializationsAndServices.forEach((specialty) => {
              cityAndNearByAreaUrls.forEach((city) => {
                allPairs.push(`/${specialty?.slug}/${city}`);
              });
            });
            newUrls.push(url, ...allPairs);
          }
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          const cityUrl = `/${
            parseUrl?.filter((url) => {
              return url?.sluggable_type === "City";
            })[0]?.slug
          }`;
          if (categoryIds.length > 0) {
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );
              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];
            const specServicesUrls = specializationsAndServices.map(
              (entity) => {
                return `/${entity?.slug}/${cityUrl}`;
              }
            );
            newUrls.push(...specServicesUrls);
          } else {
            newUrls.push(cityUrl);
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
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );

              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];

            const allPairs: any = [];
            specializationsAndServices.forEach((specialty) => {
              allPairs.push(`/${specialty?.slug}/india`);
            });
            newUrls.push(...allPairs);
          }
        }
      }

      newUrls = [...new Set(newUrls)];

      const urlLeads: any = await this.leadRepo.getLeadsByUrls(
        newUrls,
        undefined,
        filteringObj,
        facilityObj?.name
      );

      return urlLeads;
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
        // categoryObj = (
        //   await this.specializationRepo.getCategoriesBySpecializationId(spec.id)
        // )?.[0];
        type = ENTITY.SPECIALIZATION;
        specializationObj = await this.specializationRepo.getSpecializationById(
          spec.id
        );
      } else if (service) {
        // categoryObj = (
        //   await this.serviceRepo.getCategoriesByServiceId(service.id)
        // )?.[0];
        type = ENTITY.SERVICE;
        serviceObj = await this.serviceRepo.getServiceById(service.id);
      }

      return {
        name:
          categoryObj?.name ||
          specializationObj?.name ||
          serviceObj?.name ||
          null,
        type: type?.toLowerCase() || null,
        slug:
          categoryObj?.slug ||
          specializationObj?.slug ||
          serviceObj?.slug ||
          null,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async updateViewCountInRedisCache(
    entityId: number,
    entityType: string,
    viewType: string,
    xPublicUrl: string,
    page?: number
  ) {
    try {
      xPublicUrl = xPublicUrl?.replace(/\?.*$/, "");
      let viewCacheKey = `${REDIS_KEYS.PROFILE_VIEWS}:${ASSISTED_KEYS.ENTITY_ID}#${entityId}:${ASSISTED_KEYS.ENTITY_TYPE}#${entityType}:${ASSISTED_KEYS.VIEW_TYPE}#${viewType}:${ASSISTED_KEYS.X_PUBLIC_URL}#${xPublicUrl}`;
      if (page && page != 1) {
        viewCacheKey = `${REDIS_KEYS.PROFILE_VIEWS}:${
          ASSISTED_KEYS.ENTITY_ID
        }#${entityId}:${ASSISTED_KEYS.ENTITY_TYPE}#${entityType}:${
          ASSISTED_KEYS.VIEW_TYPE
        }#${viewType}:${ASSISTED_KEYS.X_PUBLIC_URL}#${
          xPublicUrl + "?page=" + page
        }`;
      }

      let currentViewCount = parseInt(
        (await redisClient.get(viewCacheKey)) || "0",
        10
      );

      currentViewCount++;

      await redisClient.set(viewCacheKey, currentViewCount, {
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
      if (
        type === Rating.UPVOTE ||
        type === Rating.DOWNVOTE ||
        type === Rating.REMOVEUPVOTE
      )
        return await this.utilityRepository.voteAnswer(answerId, type);
      else {
        throw new BadRequestException({ message: "Invalid Reaction Type" });
      }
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

  async verifyUser(phone: string) {
    try {
      return (await this.utilityRepository.verifyUser(phone))?.affected || 0;
    } catch (err: any) {
      throw err;
    }
  }

  async getDoctorDetails(facilityId: number, docSlug: string) {
    try {
      const doctorId = await this.utilityRepository.getDoctorIdBySlug(docSlug);
      const doctor_specializations =
        await this.utilityRepository.getDoctorSpecializations(doctorId.id);
      const specializationsArr = doctor_specializations.map(
        (spec) => spec?.name
      );
      const facility = await this.utilityRepository.getFacilityAddress(
        facilityId
      );
      const address = this.getFullAddressLine(
        facility?.address_line,
        facility?.additional_address_line,
        facility?.landmark
      );
      const docVisits = await this.utilityRepository.getDoctorVisits(
        doctorId.id,
        facilityId
      );
      let dayWiseSplit = {};
      if (docVisits?.visiting_hours?.display) {
        const display = docVisits.visiting_hours.display;
        const daysMapping = {
          Mon: "Monday",
          Tue: "Tuesday",
          Wed: "Wednesday",
          Thu: "Thursday",
          Fri: "Friday",
          Sat: "Saturday",
          Sun: "Sunday",
        };
        for (const key in display) {
          if (display.hasOwnProperty(key)) {
            const [days, time] = [key, display[key]];
            const splittedTime: any[] = [];
            time.forEach((range) => {
              const [start, end] = range.split(" - ");
              let current = parseTime(start);
              const endTime = parseTime(end);
              while (current <= endTime) {
                splittedTime.push(`${formatTime(current)}`);
                current = new Date(current.getTime() + 30 * 60000);
              }
            });

            function parseTime(timeStr) {
              const period = timeStr.slice(-2);
              // Extract time without the period
              let time = timeStr.slice(0, -2);
              let [hours, minutes] = time.split(":").map(Number);
              if ((period === "pm" || period === "PM") && hours !== 12)
                hours += 12;
              if ((period === "am" || period === "AM") && hours === 12)
                hours = 0;
              minutes = minutes || 0;

              const date = new Date();
              date.setHours(hours, minutes, 0, 0);

              return date;
            }

            function formatTime(date) {
              let hours = date.getHours();
              let minutes = date.getMinutes();
              const period = hours >= 12 ? "pm" : "am";

              hours = hours % 12 || 12;
              minutes = minutes < 10 ? "0" + minutes : minutes;

              return `${hours}:${minutes} ${period}`;
            }

            // Split days by the hyphen to handle ranges (e.g., Mon-Sat)
            const [startDay, endDay] = days.split("-");

            // If there's no endDay, it means the schedule is for a single day
            if (!endDay) {
              dayWiseSplit[daysMapping[startDay]] = splittedTime;
            } else {
              let recording = false;
              for (const day in daysMapping) {
                if (day === startDay) {
                  recording = true;
                }
                if (recording) {
                  dayWiseSplit[daysMapping[day]] = splittedTime;
                }
                if (day === endDay) {
                  recording = false;
                }
              }
            }
          }
        }

        function reorderDays(dayWiseSplit) {
          let count = 0;
          const daysOfWeek = [
            "Sunday",
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
          ];
          const today = new Date();

          const orderedDays = [
            ...daysOfWeek.slice(today.getDay()),
            ...daysOfWeek.slice(0, today.getDay()),
          ];

          const reorderedSplit = {};
          orderedDays.forEach((day) => {
            if (dayWiseSplit[day] && count < 6) {
              const date = getNextDate(day);
              reorderedSplit[date] = dayWiseSplit[day];
              count++;
            }
          });

          return reorderedSplit;
        }

        function getNextDate(dayOfWeek) {
          const daysOfWeek = [
            "Sunday",
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
          ];
          const resultDate = new Date();
          const today = resultDate.getDay();
          const targetDay = daysOfWeek.indexOf(dayOfWeek);
          const dayDifference = (targetDay - today + 7) % 7;
          resultDate.setDate(resultDate.getDate() + dayDifference);
          return resultDate.toISOString().split("T")[0]; // Format: YYYY-MM-DD
        }

        dayWiseSplit = reorderDays(dayWiseSplit);
      }
      return {
        doctor_specializations: specializationsArr,
        facility_address: address,
        slots: dayWiseSplit,
        facility_name: facility.name,
      };
    } catch (err: any) {
      throw err;
    }
  }

  async bookAppointment(body) {
    try {
      return await this.utilityRepository.bookAppointment(body);
    } catch (err: any) {
      throw err;
    }
  }

  getFullAddressLine(
    address_line: string,
    additional_address_line: string,
    landmark: string
  ) {
    try {
      let fullAddress = address_line ? address_line : " ";

      if (additional_address_line && fullAddress.length > 0)
        fullAddress = `${fullAddress}, ${additional_address_line}`;

      if (additional_address_line && fullAddress.length === 0)
        fullAddress = `${additional_address_line}`;

      if (landmark && fullAddress.length > 0)
        fullAddress = `${fullAddress}, ${landmark}`;

      if (landmark && fullAddress.length === 0) fullAddress = `${landmark}`;

      return fullAddress;
    } catch (err) {
      throw err;
    }
  }

  async reviewChangeChatgpt(body: any) {
    try {
      return this.utilityRepository.reviewChangeChatgpt(body);
    } catch (err) {
      throw err;
    }
  }

  async insertUrlToTranslateInRedisCache(url: string, entityType: string) {
    try {
      url = url.replace(/\?.*$/, "");
      let cacheKey = `${REDIS_KEYS.TRANSLATION}:${ASSISTED_KEYS.X_PUBLIC_URL}#${url}:${ASSISTED_KEYS.ENTITY_TYPE}#${entityType}`;
      if (!(await redisClient.get(cacheKey))) {
        await redisClient.set(cacheKey, url, {
          EX: EXPIRY.ONE_DAY,
        });
        // console.log("URL saved in redis cache");
      }
    } catch (err) {
      throw err;
    }
  }

  async getAllCategoriesServices() {
    try {
      const redisKey = `${REDIS_KEYS.CATEGORY}:${REDIS_KEYS.SERVICES_HAVING_DOCTORS}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getAllCategoriesServices.name);

        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CATEGORY, this.getAllCategoriesServices.name);
        const categories =
          await this.utilityRepository.getAllCategoriesServices();

        categories?.forEach((category) => {
          if (Array.isArray(category.services)) {
            category.services.sort((a, b) => a.name.localeCompare(b.name));
          }
        });

        let result;
        if (categories) {
          result = await Promise.all(
            categories.map(async (category) => {
              category.services = await Promise.all(
                category.services.map(async (service) => {
                  let count =
                    await this.utilityRepository.getDoctorsCountByServiceId(
                      service.id
                    );
                  if (count) {
                    count = parseInt(count.count);
                  } else {
                    count = 0;
                  }
                  return {
                    ...service,
                    count,
                  };
                })
              );
              category.services = category.services.filter(
                (service) => service.count >= 300
              );
              return category;
            })
          );
        }
        await redisClient.set(redisKey, JSON.stringify(result));
        return result;
      }
    } catch (err) {
      throw err;
    }
  }

  async getAllCategoriesSpecializations() {
    try {
      const redisKey = `${REDIS_KEYS.CATEGORY}:${REDIS_KEYS.SPECIALIZATIONS_HAVING_DOCTORS}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getAllCategoriesSpecializations.name);

        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(
          ENTITY.CATEGORY,
          this.getAllCategoriesSpecializations.name
        );
        const categories =
          await this.utilityRepository.getAllCategoriesSpecializations();

        categories?.forEach((category) => {
          if (Array.isArray(category.specializations)) {
            category.specializations.sort((a, b) =>
              a.name.localeCompare(b.name)
            );
          }
        });

        let result;
        if (categories) {
          result = await Promise.all(
            categories.map(async (category) => {
              category.specializations = await Promise.all(
                category.specializations.map(async (spec) => {
                  let count =
                    await this.utilityRepository.getDoctorsCountBySpecializationId(
                      spec.id
                    );
                  if (count) {
                    count = parseInt(count.count);
                  } else {
                    count = 0;
                  }
                  return {
                    ...spec,
                    count,
                  };
                })
              );
              category.specializations = category.specializations.filter(
                (spec) => spec.count >= 20
              );
              return category;
            })
          );
        }
        await redisClient.set(redisKey, JSON.stringify(result));
        return result;
      }
    } catch (err) {
      throw err;
    }
  }

  async getAllCategories() {
    try {
      const redisKey = `${REDIS_KEYS.CATEGORY}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getAllCategories.name);

        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CATEGORY, this.getAllCategories.name);
        const categories = await this.utilityRepository.getAllCategories();

        await redisClient.set(redisKey, JSON.stringify(categories));
        return categories;
      }
    } catch (err) {
      throw err;
    }
  }

  async getOrganizationFacilities(organizationKey: string) {
    try {
      const facilities = await this.utilityRepository.getOrganizationFacilities(
        organizationKey
      );
      const result = facilities?.map((facility) => {
        const facilityFullName = `${facility.name},${facility.area},${facility.city}`;
        return {
          id: facility.id,
          name: facilityFullName,
        };
      });
      return result;
    } catch (err) {
      throw err;
    }
  }

  async getDoctorVisitsByFacilityId(facilityId: number) {
    try {
      const doctors = await this.utilityRepository.getDoctorVisitsByFacilityId(
        facilityId
      );
      const result = doctors?.map((doctor) => {
        const doctorFullName = doctor.middle_name
          ? `${doctor.title_name} ${doctor.first_name} ${doctor.middle_name} ${doctor.last_name}`
          : `${doctor.title_name} ${doctor.first_name} ${doctor.last_name}`;
        return {
          id: doctor.id,
          name: doctorFullName,
        };
      });
      return result;
    } catch (err) {
      throw err;
    }
  }

  async getSpecializationHubPage(specSlug: string, cityId: number) {
    try {
      let service_links = {};

      let city_links = {};

      const city = await this.cityRepo.getCityById(cityId);

      const specializationEntity = await this.slugRepo.getEntityBySlug(
        specSlug
      );

      let specialization;
      if (
        !specializationEntity ||
        specializationEntity.sluggable_type !==
          _.startCase(ENTITY.SPECIALIZATION.toLowerCase())
      ) {
        throw new NotFound({ message: "Invalid Slug" });
      }

      if (
        specializationEntity &&
        specializationEntity.sluggable_type ===
          _.startCase(ENTITY.SPECIALIZATION.toLowerCase())
      ) {
        specialization = await this.specializationRepo.getSpecializationById(
          specializationEntity.sluggable_id
        );

        let categories =
          await this.specializationRepo.getSpecializationOnlyParentCategories(
            specializationEntity.sluggable_id
          );

        let categoryIds: number[] = [];
        if (categories && categories.length > 0) {
          //@ts-ignore
          categoryIds = _.without(
            categories.map((category) => {
              if (category) return category.id;
              return null;
            }),
            null
          );
        }

        let serviceIds: number[] =
          await this.categoryRepo.getServiceIdsByCategoryIds(
            categoryIds,
            ENTITY.CITY
          );

        const services = await this.cityRepo.getServicesHavingDoctorsByCityId(
          cityId,
          serviceIds
        );

        services.forEach((serviceObj) => {
          if (serviceObj) {
            service_links[
              `${serviceObj?.name} in ${city?.name}`
            ] = `/${serviceObj.slug}/${city?.slug}`;
          }
        });

        const cityIds = [
          594, 706, 783, 1750, 2145, 2707, 2715, 2763, 3378, 3659, 4460, 4759,
          4861, 4933, 5583, 1558,
        ];

        for (cityId of cityIds) {
          const city = await this.cityRepo.getCityById(cityId);
          city_links[
            `${specialization.name} in ${city?.name}`
          ] = `/${specSlug}/${city?.slug}`;
        }
        return {
          page_heading: `Find the Nearest ${specialization.spec_name} Doctor in ${city?.name}`,
          service_links,
          city_links,
        };
      }
    } catch (err) {
      throw err;
    }
  }
}
