import { getQueryManager } from "../core/dataLayes/manager";
import { Country, LeadRecord } from "../entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import DbException from "../exceptions/Db.exception";

class LeadRepository {
  async getLeadTemplates(templateIds: number[]) {
    try {
      const Result = await getQueryManager()
        .createQueryBuilder(LeadTemplate, "lead_template")
        .select(["lead_template.template_data", "lead_template.id"])
        .where("lead_template.id IN (:...templateIds)", {
          templateIds,
        })
        .getRawMany();
      return Result;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async addLead(
    body: LeadRecord & {
      lead_contact_country: string;
      service: number;
      specialization: number;
    }
  ) {
    try {
      const countryCode = await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select(["country.id"])
        .where("country.code = :code", {
          code: body?.lead_contact_country,
        })
        .getOne();
      const lead = await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(LeadRecord)
        .values({
          lead_name: body?.lead_name,
          lead_email: body?.lead_email,
          country_id: countryCode?.id,
          lead_contact: body?.lead_contact,
          lead_source: body?.lead_source,
          message: body?.message,
          lead_type_flag: body?.lead_contact_country === "IN" ? 0 : 1,
          service_id: body?.service,
          specialization_id: body?.specialization,
          created_at: new Date(),
          updated_at: new Date(),
        })

        .updateEntity(false)
        .execute();

      return lead;
    } catch (error) {
      throw new DbException(error);
    }
  }
}

export default LeadRepository;
