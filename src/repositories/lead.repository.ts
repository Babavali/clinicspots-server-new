import { getQueryManager } from "../core/dataLayes/manager";
import { Country, LeadRecord } from "../entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import DbException from "../exceptions/Db.exception";
// const querystring = require("querystring");
// const { Curl } = require("node-libcurl");
// const curlTest = new Curl();
// const terminate = curlTest.close.bind(curlTest);

type AddLeadData = {
  lead_name: string;
  lead_email: string;
  lead_contact_country: string;
  lead_contact: string;
  message: string;
  lead_source: string;
  lead_source_url: string;
  service: number;
  specialization: number;
};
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

  async addLead(body: AddLeadData) {
    try {
      const country = await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select(["country.id", "country.name"])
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
          country_id: country?.id,
          lead_country: country?.name,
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

      let payload = {
        lead_name: body?.lead_name,
        lead_email: body?.lead_email,
        lead_country: country?.name,
        lead_contact: body?.lead_contact,
        lead_source: "seo-" + body?.lead_source,
        lead_source_url: body?.lead_source_url,
        service: {
          id: body?.service,
          name: body?.service,
        },
        specialization: {
          id: body?.specialization,
          name: body?.specialization,
        },
        message: body?.message,
        lead_type_flag: body?.lead_contact_country === "IN" ? 0 : 1,
        seo_ppc_flag: 0,
        submit: "submit",
        api_auth_token: "PS14RxJeLAUv",
      };

      const { curly } = require("node-libcurl");
      const querystring = require("querystring");

      const data = await curly.post(
        "https://sales.clinicspots.com/new_system_insert_lead_api.php?",
        {
          postFields: querystring.stringify(payload),
          CONNECTTIMEOUT: 10,
          // httpHeader: [
          //   "Content-Type: application/json",
          //   "Accept: application/json",
          // ],
          SSL_VERIFYHOST: false,
          SSL_VERIFYPEER: false,
        }
      );
      let result = {
        success: false,
        message: "Something went wrong",
        data: {
          legacy_system: data,
          current_system: lead,
        },
      };
      if (lead) {
        result.success = true;
        result.message = "Lead added successfully";
      }
      return result;
    } catch (error) {
      throw new DbException(error);
    }
  }
}

export default LeadRepository;
