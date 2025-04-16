import { getQueryManager } from "../core/dataLayes/manager";
import { Lead } from "../entity/lead.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import _ from "lodash";
import { validationRulesForSendingLeads } from "../utils/validationRules";
import { ENTITY } from "../utils/enums/entity.enum";
import { GetSlugEntity, GetSpecEntity } from "../types/GetEntity.type";
import { DOCTOR_LISTING_TYPE } from "../utils/listingType.util";
import moment from "moment";
import config from "../config";
import axios from "axios";
import EmailService from "../services/email.service";
import { Page } from "../entity";

async function sendNewLeadMessages() {
  try {
    const slugRepo = container.cradle.slugRepo;
    const doctorRepo = container.cradle.doctorRepo;
    const categoryRepo = container.cradle.categoryRepo;
    const areaRepo = container.cradle.areaRepo;
    const validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
    const specializationRepo = container.cradle.specializationRepo;
    const serviceRepo = container.cradle.serviceRepository;
    // const cityRepo = container.cradle.cityRepository;
    // const topCityIdsIndia = [2707, 706, 1558, 3659, 4460, 2763, 783, 5583];
    let leads:
      | {
          id: number;
          category_id: number;
          source_url: string;
        }[]
      | undefined = await getQueryManager()
      .createQueryBuilder(Lead, "lead")
      .select([
        "lead.id AS id",
        "lead.enquirer_name AS enquirer_name",
        "lead.message AS message",
        "lead.category_id AS category_id",
        "lead.source_url AS source_url",
      ])
      .where("lead.created_at > :timestamp", {
        timestamp: moment().subtract(2, "hour").toDate(),
      })
      .andWhere("lead.lead_source NOT IN (:...source)", {
        source: ["PPC", "PPC_MANUAL"],
      })
      .getRawMany();

    //! Replacing https://www.clinicspots.com with empty string as we have pages saved without domain

    let urls = leads.map((lead) => {
      //@ts-ignore
      return lead?.source_url?.replace(/^https:\/\/www\.clinicspots\.com/, "");
    });
    urls = urls.filter((url) => {
      return url?.indexOf("clinicspots.in") === -1;
    });

    let categoryIds: (number | undefined)[] = [];

    for (let i = 0; i < urls.length; i++) {
      const lead = leads.filter((lead) => {
        return lead?.source_url?.indexOf(urls[i]) > -1;
      })[0];

      let newUrls: any = [];
      const url = urls[i];
      const parseUrl: GetSlugEntity[] = [];
      if (url) {
        const segments: string[] = url?.replace(/^\/|\/$/g, "").split("/");

        const newSegments = segments?.filter((segment) => {
          return ![
            "doctors",
            "doctor",
            "clinics",
            "clinic",
            "hospitals",
            "hospital",
          ].includes(segment);
        });
        if (newSegments && newSegments.length > 0) {
          for (const segment of newSegments) {
            parseUrl.push(await slugRepo.getEntityBySlug(segment));
          }

          // Make params object from the url
          const typeMapping = {
            [_.startCase(ENTITY.SPECIALIZATION.toLowerCase())]:
              "specialization",
            [_.startCase(ENTITY.SERVICE.toLowerCase())]: "service",
            [_.startCase(ENTITY.COUNTRY.toLowerCase())]: "country",
            [_.startCase(ENTITY.CITY.toLowerCase())]: "city",
            [_.startCase(ENTITY.AREA.toLowerCase())]: "area",
            [_.startCase(ENTITY.DOCTOR.toLowerCase())]: "doctor",
            [_.startCase(ENTITY.CATEGORY.toLowerCase())]: "category",
            [_.startCase(ENTITY.FACILITY.toLowerCase())]: "facility",
          };

          const resultObject = parseUrl?.reduce((result: any, item: any) => {
            const type = typeMapping[item?.sluggable_type];
            if (type) {
              result[type] = item.slug;
            }
            return result;
          }, {});

          const { pageType, specialization, service } =
            await validatePageSlugs.execute(
              url,
              resultObject,
              validationRulesForSendingLeads()
            );

          const categories = specialization
            ? await specializationRepo.getCategoriesBySpecializationId(
                specialization?.sluggable_id
              )
            : await serviceRepo.getCategoriesByServiceId(service?.sluggable_id);
          if (categories.length > 0)
            categoryIds = categories.map((category) => {
              return category?.id;
            });

          if (
            [
              DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
              DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
            ].includes(pageType)
          ) {
            const areaSlugObject = parseUrl?.find(
              (segment) => segment?.sluggable_type === "Area"
            );

            const nearByAreas = await areaRepo.getNearByAreas(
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
                const spec = await categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
                const services = await categoryRepo.getServicesByCategoryId(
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

              const customDoctorPages = await getCustomDoctorsFromURLs(newUrls);

              const doctorIds: any = [];
              customDoctorPages?.map((page) => {
                if (page?.ordered_doctors && page?.ordered_doctors.length > 0)
                  doctorIds.push(...page?.ordered_doctors);
              });

              if (doctorIds.length > 0) {
                const promotedDoctors =
                  await doctorRepo.getPromotedDoctorsPhoneNumbersFromDoctorIds(
                    doctorIds
                  );

                const phoneNumbers = promotedDoctors?.map((doctor) => {
                  if (doctor.whatsapp_number) {
                    return doctor.whatsapp_number;
                  }
                  return doctor.phone;
                });

                const filteredPhoneNumberArray = phoneNumbers?.filter(
                  (phoneNumber) => phoneNumber !== null
                );

                await sendMessageToPhoneNumbersArray(
                  filteredPhoneNumberArray,
                  lead
                );
              }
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
                const spec = await categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
                const services = await categoryRepo.getServicesByCategoryId(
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

              const customDoctorPages = await getCustomDoctorsFromURLs(newUrls);
              const doctorIds: any = [];
              customDoctorPages?.map((page) => {
                if (page?.ordered_doctors && page?.ordered_doctors.length > 0)
                  doctorIds.push(...page?.ordered_doctors);
              });

              if (doctorIds.length > 0) {
                const promotedDoctors =
                  await doctorRepo.getPromotedDoctorsPhoneNumbersFromDoctorIds(
                    doctorIds
                  );

                const phoneNumbers = promotedDoctors?.map((doctor) => {
                  if (doctor.whatsapp_number !== null) {
                    return doctor.whatsapp_number;
                  }
                  return doctor.phone;
                });
                const filteredPhoneNumberArray = phoneNumbers?.filter(
                  (phoneNumber) => phoneNumber !== null
                );

                await sendMessageToPhoneNumbersArray(
                  filteredPhoneNumberArray,
                  lead
                );
              }
            }
          } else if (
            [
              DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
              DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
            ].includes(pageType)
          ) {
            if (categoryIds) {
              // const topCities = await cityRepo.getCityObjByCityIds(
              //   topCityIdsIndia
              // );
              let specializationsAndServices: GetSpecEntity[] = [];
              for (let i = 0; i < categoryIds.length; i++) {
                const spec = await categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
                const services = await categoryRepo.getServicesByCategoryId(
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
              const customDoctorPages = await getCustomDoctorsFromURLs(newUrls);

              const doctorIds: any = [];
              customDoctorPages?.map((page) => {
                if (page?.ordered_doctors && page?.ordered_doctors.length > 0)
                  doctorIds.push(...page?.ordered_doctors);
              });

              if (doctorIds.length > 0) {
                const promotedDoctors =
                  await doctorRepo.getPromotedDoctorsPhoneNumbersFromDoctorIds(
                    doctorIds
                  );

                const phoneNumbers = promotedDoctors?.map((doctor) => {
                  if (doctor.whatsapp_number !== null) {
                    return doctor.whatsapp_number;
                  }
                  return doctor.phone;
                });
                const filteredPhoneNumberArray = phoneNumbers?.filter(
                  (phoneNumber) => phoneNumber !== null
                );

                await sendMessageToPhoneNumbersArray(
                  filteredPhoneNumberArray,
                  lead
                );
              }
            }
          }
        }
      }
    }
  } catch (err: any) {
    handleDbException(err);
  }
}

async function sendMessageToPhoneNumbersArray(phoneNumbers, lead) {
  try {
    // console.log(lead);

    if (phoneNumbers.length > 0) {
      const doctorRepo = container.cradle.doctorRepo;
      const emailService = new EmailService();
      const from = "support@clinicspots.info";
      const to = "mrigank@clinicspots.com";
      const subject = "Sending leads to doctors on whatsapp.";
      const html = `
    Lead Details
    ${JSON.stringify(lead)}
    Doctor Details
    ${JSON.stringify(phoneNumbers)}
    `;

      await emailService.sendMail(from, to, subject, html);
      for (let index = 0; index < phoneNumbers.length; index++) {
        const phoneNumber = phoneNumbers[index];
        const doctor = await doctorRepo.getDoctorByPhoneNumber(phoneNumber);
        if (doctor?.doctorWidget_key) {
          const url = `https://clinicspots.com/doctor-analytics/${doctor.doctorWidget_key}?source=LEADS_TO_CLIENTS_WHATSAPP`;

          const requestBody = {
            messaging_product: "whatsapp",
            to: phoneNumber, // Replace with the recipient's phone number
            type: "template",
            template: {
              name: "send_leads_to_doctor",
              language: {
                code: "en",
              },
              components: [
                {
                  type: "body",
                  parameters: [
                    {
                      type: "text",
                      text: `${lead?.enquirer_name}`,
                    },
                    {
                      type: "text",
                      text: `${lead?.message || "Contact"}`,
                    },
                    {
                      type: "text",
                      text: url,
                    },
                  ],
                },
                {
                  type: "button",
                  sub_type: "url",
                  index: 0,
                  parameters: [
                    {
                      type: "text",
                      text: url,
                    },
                  ],
                },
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
        }
      }
    }
  } catch (err: any) {
    handleDbException(err);
  }
}

async function getCustomDoctorsFromURLs(urls: string[]) {
  const utilityService = container.cradle.utilityService;
  try {
    const doctors = await getQueryManager()
      .createQueryBuilder(Page, "page")
      .select([
        "page.url AS url",
        "page.meta_data AS meta_data",
        "json_extract(page.meta_data, '$.ordered_doctors[*].id') AS ordered_doctors",
      ])
      .where("page.url IN (:...urls)", { urls })
      .getRawMany();
    doctors.forEach((obj) => utilityService.parseJSONFields(obj));
    return doctors;
  } catch (err: any) {
    handleDbException(err);
  }
}
export default sendNewLeadMessages;
