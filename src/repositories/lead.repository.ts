import config from "../config";
import { getQueryManager } from "../core/dataLayes/manager";
import { Country, LeadRecord } from "../entity";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
import DbException from "../exceptions/Db.exception";
import EmailService from "../services/email.service";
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

  async addDoctorLead(body) {
    try {
      const lead = await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(DoctorLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          source: body?.source,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();

      let payload = {
        name: body?.name,
        email: body?.email,
        phone: body?.phone,
        message: body?.message,
        source: body?.source,

        submit: "submit",
        api_auth_token: "PS14RxJeLAUv",
      };

      const { curly } = require("node-libcurl");
      const querystring = require("querystring");

      const data = await curly.post(
        "https://sales.clinicspots.com/new_system_doctor_lead_api.php?",
        {
          postFields: querystring.stringify(payload),
          CONNECTTIMEOUT: 10,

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

      result.success = true;
      result.message = "Lead added successfully";
      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "sachanyash123@gmail.com";
      const subject = "Hey! someone enquired through ContactUs Page.";
      const html = `A new user has submitted a query, please kindly get back to them.<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body.message}<br>
        Thank You.`;

      await emailService.sendMail({
        from,
        to,
        subject,
        html,
      });
      //TODO(send email)whatsapp message and gallabox as well
      // for sending whatsapp message
      // console.log(
      //   querystring.stringify({
      //     body: JSON.stringify({
      //       channelId: config.gallabox.whatsapp_channel_id,
      //       channelType: "whatsapp",
      //       recipient: {
      //         name: body.name,
      //         phone: body.phone,
      //       },
      //       whatsapp: {
      //         type: "template",
      //         template: {
      //           templateName: "onboarding_and_app_details",
      //           bodyValues: {
      //             name: body.name,
      //           },
      //         },
      //       },
      //     }),
      //   })
      // );

      const httpHeaders = {
        "Content-Type": "application/json",
        Accept: "application/json",
        apiKey: `${config.gallabox.api_key}`,
        apiSecret: `${config.gallabox.api_secret}`,
      };

      const myHeaders = new Headers(httpHeaders);
      // console.log(myHeaders);

      const response = await fetch(
        `${config.gallabox.url}/devapi/messages/whatsapp`,
        {
          method: "POST",
          body: querystring.stringify({
            body: JSON.stringify({
              channelId: config.gallabox.whatsapp_channel_id,
              channelType: "whatsapp",
              recipient: {
                name: body.name,
                phone: body.phone,
              },
              whatsapp: {
                type: "template",
                template: {
                  templateName: "onboarding_and_app_details",
                  bodyValues: {
                    name: body.name,
                  },
                },
              },
            }),
          }),
          headers: myHeaders,
        }
      );
      console.log(response);

      // const client = await curly.post(
      //   `${config.gallabox.url}/devapi/messages/whatsapp`,
      //   {
      //     postFields: querystring.stringify({
      //       body: JSON.stringify({
      //         channelId: config.gallabox.whatsapp_channel_id,
      //         channelType: "whatsapp",
      //         recipient: {
      //           name: body.name,
      //           phone: body.phone,
      //         },
      //         whatsapp: {
      //           type: "template",
      //           template: {
      //             templateName: "onboarding_and_app_details",
      //             bodyValues: {
      //               name: body.name,
      //             },
      //           },
      //         },
      //       }),
      //     }),
      //     CONNECTTIMEOUT: 10,
      //     httpHeader: [
      //       "Content-Type: application/json",
      //       "Accept: application/json",
      //       `apiKey: ${config.gallabox.api_key}`,
      //       `apiSecret: ${config.gallabox.api_secret}`,
      //     ],
      //     SSL_VERIFYHOST: false,
      //     SSL_VERIFYPEER: false,
      //   }
      // );
      // console.log(client);

      return "Details submitted successfully";
    } catch (error) {
      throw new DbException(error);
    }
  }

  async addPartnerLead(body) {
    try {
      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(PartnerLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          source: body?.source,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();

      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "sachanyash123@gmail.com";
      const subject = "Hey! I'm interested in partnering with ClinicSpots.";
      const html = `A new user has shown an interest in partnering with us, please kindly get back to them..<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body.message}<br>
        Thank You.`;

      await emailService.sendMail({
        from,
        to,
        subject,
        html,
      });

      return "Details submitted successfully";
    } catch (error) {
      throw new DbException(error);
    }
  }

  async addContactUsLead(body) {
    try {
      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(ContactUsLeadRecord)
        .values({
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "sachanyash123@gmail.com";
      const subject = "Hey! someone enquired through ContactUs Page.";
      const html = `A new user has submitted a query, please kindly get back to them.<br>
      Below are the details submitted by the user.<br>
      Name: ${body.name}<br>
      Phone No: ${body.phone}<br>
      Email: ${body.email}<br>
      Message: ${body.message}<br>
      Thank You.`;

      await emailService.sendMail({
        from,
        to,
        subject,
        html,
      });

      return "Details submitted successfully";
    } catch (error) {
      throw new DbException(error);
    }
  }
}

export default LeadRepository;
