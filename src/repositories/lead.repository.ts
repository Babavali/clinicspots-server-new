import { getQueryManager } from "../core/dataLayes/manager";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
import DbException from "../exceptions/Db.exception";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import moment from "moment";
import { Brackets } from "typeorm";
import {
  ASSISTED_KEYS_ENUM,
  REDIS_KEYS,
} from "../utils/enums/redisQueryParameters.enum";
class LeadRepository {
  async getLeadTemplates(templateIds: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS_ENUM.TEMPLATE_ID}#${templateIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const Result = await getQueryManager()
          .createQueryBuilder(LeadTemplate, "lead_template")
          .select(["lead_template.template_data", "lead_template.id"])
          .where("lead_template.id IN (:...templateIds)", {
            templateIds,
          })
          .getRawMany();
        await redisClient.set(
          `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS_ENUM.TEMPLATE_ID}#${templateIds}`,
          JSON.stringify(Result),
          {
            EX: 15 * (60 * 60 * 24), // 15 days
          }
        );
        return Result;
      }
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async addDoctorLead(body: DoctorLeadRecord, cityId: number) {
    try {
      let saleEmpId: number | null = null;
      const mostRecentLead = await getQueryManager()
        .createQueryBuilder(DoctorLeadRecord, "doc_leads")
        .select(["doc_leads.sales_emp_id AS sales_emp_id"])
        .orderBy("doc_leads.created_at", "DESC")
        .getRawOne();

      /**
       * We will now assign doctor leads in alternatively
       * One time to pushpanjali and one time to roma
       */

      // PUSHPANJALI
      if (mostRecentLead.sales_emp_id === 55) {
        saleEmpId = 54;
      }
      // ROMA
      if (mostRecentLead.sales_emp_id === 54) {
        saleEmpId = 55;
      }

      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(DoctorLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          source: body?.source,
          city_id: cityId,
          form_position: body?.form_position,
          //@ts-ignore
          sales_emp_id: saleEmpId,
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
      let saleEmpId: number | null = null;
      const mostRecentLead = await getQueryManager()
        .createQueryBuilder(PartnerLeadRecord, "par_leads")
        .select(["par_leads.sales_emp_id AS sales_emp_id"])
        .orderBy("par_leads.created_at", "DESC")
        .getRawOne();

      /**
       * We will now assign doctor leads in alternatively
       * One time to pushpanjali and one time to roma
       */

      // PUSHPANJALI
      if (mostRecentLead.sales_emp_id === 55) {
        saleEmpId = 54;
      }
      // ROMA
      if (mostRecentLead.sales_emp_id === 54) {
        saleEmpId = 55;
      }

      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(PartnerLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message.length > 0 ? body?.message : "",
          source: body?.source,
          city_id: body?.city_id,
          form_position: body?.form_position,
          //@ts-ignore
          sales_emp_id: saleEmpId,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
      return true;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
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
      throw new DbException({ message: error?.message });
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
        .getRawOne()
    } catch (error) {
      handleDbException(error);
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
        .getRawOne()
    } catch (error) {
      handleDbException(error);
    }
  }
}



export default LeadRepository;
