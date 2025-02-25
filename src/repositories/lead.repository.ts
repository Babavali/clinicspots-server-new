import { getQueryManager } from "../core/dataLayes/manager";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import moment from "moment";
import { Brackets } from "typeorm";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { STATUSES } from "../utils/enums/leadStatuses.enum";
import LooseObject from "../types/LooseObject";
import { Lead } from "../entity/lead.entity";
import { Category, City, Country, Service, Specialization } from "../entity";
import { PatientLead } from "../entity/patientLeads";
import { PatientAccount } from "../entity/patientAccounts";
import { FilteringObj } from "../utils/type";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
class LeadRepository {
  async getLeadTemplates(
    templateIds: number[]
  ): Promise<{ id: number; template_data: LooseObject }[]> {
    try {
      if (templateIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.TEMPLATE_IDS}#${templateIds}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.LEAD, this.getLeadTemplates.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.LEAD, this.getLeadTemplates.name);

          const result = await getQueryManager()
            .createQueryBuilder(LeadTemplate, "lead_template")
            .select([
              "lead_template.id AS id",
              "lead_template.template_data AS template_data",
            ])
            .where("lead_template.id IN (:...templateIds)", {
              templateIds,
            })
            .getRawMany();

          result.forEach((obj) => this.parseJSONFields(obj));

          await redisClient.set(
            `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.TEMPLATE_IDS}#${templateIds}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return result;
        }
      }

      return [];
    } catch (err: any) {
      throw handleDbException(err);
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

  async addDoctorLead(body: DoctorLeadRecord, cityId: number) {
    try {
      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(DoctorLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          source: body?.source || "WEB_SEO",
          //@ts-ignore
          city_id: cityId || null,
          form_position: body?.form_position,
          sales_emp_id: body.source === "DIGITAL" ? undefined : 87,
          current_status: STATUSES.OPEN,
          plan: body?.plan,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
      return true;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async addPartnerLead(body: PartnerLeadRecord & { form_position: string }) {
    try {
      // let saleEmpId: number | null = null;
      // const mostRecentLead = await getQueryManager()
      //   .createQueryBuilder(PartnerLeadRecord, "par_leads")
      //   .select(["par_leads.sales_emp_id AS sales_emp_id"])
      //   .orderBy("par_leads.created_at", "DESC")
      //   .getRawOne();

      // /**
      //  * We will now assign doctor leads in alternatively
      //  * One time to pushpanjali and one time to roma
      //  */

      // // PUSHPANJALI
      // if (mostRecentLead.sales_emp_id === 55) {
      //   saleEmpId = 54;
      // }
      // // ROMA
      // if (mostRecentLead.sales_emp_id === 54) {
      //   saleEmpId = 55;
      // }

      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(PartnerLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message.length > 0 ? body?.message : "",
          source: body?.source || "WEB_SEO",
          city_id: body?.city_id,
          form_position: body?.form_position,
          sales_emp_id: 55,
          current_status: STATUSES.OPEN,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
      return true;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async addContactUsLead(
    body: ContactUsLeadRecord & { form_position: string }
  ) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(ContactUsLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          form_position: body?.form_position,
          city_id: body?.city_id,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async checkDuplicatePartnerLead(body: PartnerLeadRecord) {
    try {
      return getQueryManager()
        .createQueryBuilder(PartnerLeadRecord, "par_leads")
        .where("par_leads.created_at > :startDate", {
          startDate: moment().subtract(6, "months").toISOString().slice(0, 10),
        })
        .andWhere(
          new Brackets((qb) => {
            qb.where("par_leads.email = :email", {
              email: body.email,
            }).orWhere("par_leads.phone = :phone", {
              phone: body.phone,
            });
          })
        )
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getLeadsByUrls(
    urls: string[],
    pageOptionsDto: PageOptionsDto | undefined,
    filteringObj?: FilteringObj,
    entity?: any
  ) {
    try {
      const sourceUrlConditions = urls
        .map((url) => `lead.source_url LIKE '%${url}%'`)
        .join(" OR ");
      let leads: any = getQueryManager()
        .createQueryBuilder(Lead, "lead")
        .select([
          "lead.id AS id",
          "lead.enquirer_name AS name",
          "lead.enquirer_email AS email",
          "lead.enquirer_phone AS phone",
          "lead.enquirer_email AS email",
          "lead.message AS message",
          "lead.source_url AS source_url",
          "category.name AS category",
          "specialization.name AS specialization",
          "service.name AS service",
          "country.name AS country_name",
          "lead.created_at AS created_at",
          "city.name AS city_name",
          entity ? `'${entity}' AS entity_name` : `'' AS entity_name`,
        ])
        .leftJoin(Category, "category", "category.id = lead.category_id")
        .leftJoin(
          Specialization,
          "specialization",
          "specialization.id = lead.specialization_id"
        )
        .leftJoin(Service, "service", "service.id = lead.service_id")
        .leftJoin(Country, "country", "country.id = lead.enquirer_country_id")
        .leftJoin(PatientLead, "patientLead", "patientLead.lead_id = lead.id")
        .leftJoin(
          PatientAccount,
          "patientAccount",
          "patientAccount.id = patientLead.patient_id"
        )
        .leftJoin(City, "city", "city.id = patientAccount.city_id")
        .where("lead.enquirer_country_id = 101")
        .andWhere(`(${sourceUrlConditions})`);

      if (!filteringObj?.lead_date_from && !filteringObj?.lead_date_to) {
        leads.andWhere("lead.created_at > :created_at", {
          created_at: moment().subtract(1, "month").startOf("month").toDate(),
        });
      }

      if (filteringObj?.lead_date_from) {
        leads.andWhere("lead.created_at >= :start_date", {
          start_date: filteringObj.lead_date_from,
        });
      }

      if (filteringObj?.lead_date_to) {
        leads.andWhere("lead.created_at <= :end_date", {
          end_date: filteringObj.lead_date_to,
        });
      }

      if (filteringObj?.start_date) {
        leads.andWhere("lead.created_at >= :start_date", {
          start_date: moment(filteringObj.start_date)
            .startOf("day")
            .format("YYYY-MM-DD HH:mm:ss"),
        });
      }

      if (filteringObj?.end_date) {
        leads.andWhere("lead.created_at <= :end_date", {
          end_date: moment(filteringObj.end_date)
            .endOf("day")
            .format("YYYY-MM-DD HH:mm:ss"),
        });
      }

      if (filteringObj?.name) {
        leads.andWhere("lead.enquirer_name LIKE :name", {
          name: `%${filteringObj.name}%`,
        });
      }

      if (filteringObj?.phone) {
        leads.andWhere("lead.enquirer_phone LIKE :phone", {
          phone: `%${filteringObj.phone}%`,
        });
      }

      if (filteringObj?.specialization) {
        leads.andWhere("specialization.name LIKE :name", {
          name: `%${filteringObj.specialization}%`,
        });
      }

      let resultedLeads;
      if (pageOptionsDto) {
        resultedLeads = await leads
          .orderBy("lead.created_at", "DESC")
          .groupBy("lead.id")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .getRawMany();
      } else {
        resultedLeads = await leads
          .orderBy("lead.created_at", "DESC")
          .groupBy("lead.id")
          .getRawMany();
        return resultedLeads;
      }
      const total = await leads.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      return new PageDto(resultedLeads, pageMetaDto);
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getLeadsByUrlAndCategoryIds(
    urls: string[],
    categoryIds: (number | undefined)[],
    filteringObj?: FilteringObj
  ) {
    try {
      const leadsPromises = urls.map(async (url) => {
        let leads = getQueryManager()
          .createQueryBuilder(Lead, "lead")
          .select([
            "lead.id AS id",
            "lead.enquirer_name AS name",
            "lead.enquirer_phone AS phone",
            "lead.message AS message",
            "lead.source_url AS source_url",
            "category.name AS category",
            "specialization.name AS specialization",
            "service.name AS service",
            "country.name AS country_name",
            `'${url}' AS url`,
            "DATE_FORMAT(lead.created_at, '%e %b %Y %h:%i %p') AS created_at",
            "city.name AS city_name",
          ])
          .leftJoin(Category, "category", "category.id = lead.category_id")
          .leftJoin(
            Specialization,
            "specialization",
            "specialization.id = lead.specialization_id"
          )
          .leftJoin(Service, "service", "service.id = lead.service_id")
          .leftJoin(PatientLead, "patientLead", "patientLead.lead_id = lead.id")
          .leftJoin(
            PatientAccount,
            "patientAccount",
            "patientAccount.id = patientLead.patient_id"
          )
          .leftJoin(City, "city", "city.id = patientAccount.city_id")
          .leftJoin(Country, "country", "country.id = lead.enquirer_country_id")
          .where("lead.source_url LIKE :url", { url: `%${url}%` })
          .andWhere("lead.category_id IN (:...categoryIds)", { categoryIds })
          .andWhere("lead.enquirer_country_id = 101");

        if (!filteringObj?.lead_date_from && !filteringObj?.lead_date_to) {
          leads.andWhere("lead.created_at > :created_at", {
            created_at: moment().subtract(1, "month").startOf("month").toDate(),
          });
        }

        if (filteringObj?.lead_date_from) {
          leads.andWhere("lead.created_at >= :start_date", {
            start_date: filteringObj.lead_date_from,
          });
        }

        if (filteringObj?.lead_date_to) {
          leads.andWhere("lead.created_at <= :end_date", {
            end_date: filteringObj.lead_date_to,
          });
        }

        if (filteringObj?.name) {
          leads.andWhere("lead.enquirer_name LIKE :name", {
            name: `%${filteringObj.name}%`,
          });
        }

        if (filteringObj?.phone) {
          leads.andWhere("lead.enquirer_phone LIKE :phone", {
            phone: `%${filteringObj.phone}%`,
          });
        }

        if (filteringObj?.specialization) {
          leads.andWhere("specialization.name LIKE :name", {
            name: `%${filteringObj.specialization}%`,
          });
        }
        return await leads.getRawMany();
      });

      const results = await Promise.all(leadsPromises);

      // Flatten the array of results (if needed)
      const flattenedResults = results.flat();

      return flattenedResults;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async checkDuplicateDoctorLead(body: DoctorLeadRecord) {
    try {
      return getQueryManager()
        .createQueryBuilder(DoctorLeadRecord, "doc_leads")
        .where("doc_leads.created_at > :startDate", {
          startDate: moment().subtract(6, "months").toISOString().slice(0, 10),
        })
        .andWhere(
          new Brackets((qb) => {
            qb.where("doc_leads.email = :email", {
              email: body.email,
            }).orWhere("doc_leads.phone = :phone", {
              phone: body.phone,
            });
          })
        )
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default LeadRepository;
