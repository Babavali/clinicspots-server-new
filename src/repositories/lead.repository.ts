import { getQueryManager } from "../core/dataLayes/manager";
import { LeadRecord } from "../entity";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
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
    } & { lead_form_position: string },
    country: { id: number; name: string } | null
  ) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(LeadRecord)
        .values({
          lead_name: body?.lead_name,
          lead_email: body?.lead_email,
          country_id: country?.id,
          lead_country: country?.name,
          lead_contact: body?.lead_contact,
          lead_source: body?.lead_source,
          message: body?.message,
          lead_type_flag: body?.lead_contact_country === "IN" ? 0 : 1,
          form_position: body?.lead_form_position,
          service_id: body?.service_id,
          specialization_id: body?.specialization_id,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async addDoctorLead(body: DoctorLeadRecord & { lead_form_position: string }) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(DoctorLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          source: body?.source,
          form_position: body?.lead_form_position,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async addPartnerLead(
    body: PartnerLeadRecord & { lead_form_position: string }
  ) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(PartnerLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message.length > 0 ? body?.message : "",
          source: body?.source,
          form_position: body?.lead_form_position,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async addContactUsLead(
    body: ContactUsLeadRecord & { lead_form_position: string }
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
          form_position: body?.lead_form_position,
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
