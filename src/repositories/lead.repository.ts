import { getQueryManager } from "../core/dataLayes/manager";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
import DbException from "../exceptions/Db.exception";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
class LeadRepository {
  async getLeadTemplates(templateIds: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.TEMPLATE_ID}#${templateIds}`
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
          `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.TEMPLATE_ID}#${templateIds}`,
          JSON.stringify(Result),
          {
            EX: EXPIRY.FOURTEEN_DAYS, // 15 days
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
}

export default LeadRepository;
