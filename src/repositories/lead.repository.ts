import { getQueryManager } from "../core/dataLayes/manager";
import { Country, LeadRecord } from "../entity";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { LeadTemplate } from "../entity/leadTemplate.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
import DbException from "../exceptions/Db.exception";
import EmailService from "../services/email.service";
const { curly } = require("node-libcurl");
const querystring = require("querystring");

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

      const data = await curly.post(
        "https://sales.clinicspots.com/new_system_insert_lead_api.php?",
        {
          postFields: querystring.stringify(payload),
          CONNECTTIMEOUT: 10,
          SSL_VERIFYHOST: false,
          SSL_VERIFYPEER: false,
        }
      );

      if (lead) {
        return {
          success: true,
          message: "Lead added successfully",
          data: {
            legacy_system: data,
            current_system: lead,
          },
        };
      }

      curly.on("error", (err) => {
        console.log(err);
        return {
          success: false,
          message: "Something went wrong",
          data: {
            legacy_system: err,
            current_system: lead,
          },
        };
      });
    } catch (error) {
      throw new DbException(error);
    }
  }

  async addDoctorLead(body: DoctorLeadRecord) {
    try {
      let promiseArr: any = [];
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

      const data = curly.post(
        "https://sales.clinicspots.com/new_system_doctor_lead_api.php?",
        {
          postFields: querystring.stringify(payload),
          CONNECTTIMEOUT: 10,
          SSL_VERIFYHOST: false,
          SSL_VERIFYPEER: false,
        }
      );

      promiseArr.push(data);
      //Email sent to support and tech email ids.
      const emailService1 = new EmailService();
      const from1 = "support@clinicspots.com";
      const to1 = "support@clinicspots.com";
      const subject1 = "Hey! someone enquired through ContactUs Page.";
      const html1 = `A new user has submitted a query, please kindly get back to them.<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body.message}<br>
        Thank You.`;

      const email1 = emailService1.sendMail(from1, to1, subject1, html1);
      promiseArr.push(email1);

      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "tech@digicores.com";
      const subject = "Hey! someone enquired through ContactUs Page.";
      const html = `A new user has submitted a query, please kindly get back to them.<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body.message}<br>
        Thank You.`;

      const email = emailService.sendMail(from, to, subject, html);
      promiseArr.push(email);

      const res = await Promise.all(promiseArr);

      //TODO(Send email)whatsapp message and gallabox as well
      //TODO(Not working, might be due to lack of payment on the gallabox account.First make the payment then enable this module.)

      // Send a POST request
      // await axios({
      //   method: "post",
      //   url: `${config.gallabox.url}/devapi/messages/whatsapp`,
      //   data: JSON.stringify({
      //     channelId: `${config.gallabox.whatsapp_channel_id}`,
      //     channelType: "whatsapp",
      //     recipient: {
      //       name: body.name,
      //       phone: body.phone,
      //     },
      //     whatsapp: {
      //       type: "template",
      //       template: {
      //         templateName: "onboarding_and_app_details",
      //         bodyValues: {
      //           name: body.name,
      //         },
      //       },
      //     },
      //   }),
      //   headers: {
      //     apiKey: `${config.gallabox.api_key}`,
      //     apiSecret: `${config.gallabox.api_secret}`,
      //     "Content-Type": "application/json",
      //     Accept: "application/json",
      //   },
      // }).then((response) => {
      //   console.log(response.data);
      // });

      //Saving the contact in Gallabox
      // await axios({
      //   method: "post",
      //   url: `${config.gallabox.url}/devapi/accounts/${config.gallabox.account_id}/contacts`,
      //   data: JSON.stringify({
      //     name: body.name,
      //     email: [body.email],
      //     phone: [body.phone],
      //   }),
      //   headers: {
      //     apiKey: `${config.gallabox.api_key}`,
      //     apiSecret: `${config.gallabox.api_secret}`,
      //     "Content-Type": "application/json",
      //     Accept: "application/json",
      //   },
      // }).then((response) => {
      //   console.log(response.data);
      // });

      if (lead) {
        return {
          success: true,
          message: "Lead added successfully",
          data: {
            legacy_system: res[0],
            current_system: lead,
          },
        };
      }
    } catch (error) {
      console.log(error);

      throw new DbException(error);
    }
  }

  async addPartnerLead(body: PartnerLeadRecord) {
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

      const emailService1 = new EmailService();
      const from1 = "support@clinicspots.com";
      const to1 = "support@clinicspots.com";
      const subject1 = "Hey! I'm interested in partnering with ClinicSpots.";
      const html1 = `A new user has shown an interest in partnering with us, please kindly get back to them..<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body.message}<br>
        Thank You.`;

      await emailService1.sendMail(from1, to1, subject1, html1);

      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "tech@digicores.com";
      const subject = "Hey! I'm interested in partnering with ClinicSpots.";
      const html = `A new user has shown an interest in partnering with us, please kindly get back to them..<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body.message}<br>
        Thank You.`;

      await emailService.sendMail(from, to, subject, html);

      return "Details submitted successfully";
    } catch (error) {
      throw new DbException(error);
    }
  }

  async addContactUsLead(body: ContactUsLeadRecord) {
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

      const emailService1 = new EmailService();
      const from1 = "support@clinicspots.com";
      const to1 = "support@clinicspots.com";
      const subject1 = "Hey! someone enquired through ContactUs Page.";
      const html1 = `A new user has submitted a query, please kindly get back to them.<br>
      Below are the details submitted by the user.<br>
      Name: ${body.name}<br>
      Phone No: ${body.phone}<br>
      Email: ${body.email}<br>
      Message: ${body.message}<br>
      Thank You.`;

      await emailService1.sendMail(from1, to1, subject1, html1);

      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "tech@digicores.com";
      const subject = "Hey! someone enquired through ContactUs Page.";
      const html = `A new user has submitted a query, please kindly get back to them.<br>
      Below are the details submitted by the user.<br>
      Name: ${body.name}<br>
      Phone No: ${body.phone}<br>
      Email: ${body.email}<br>
      Message: ${body.message}<br>
      Thank You.`;

      await emailService.sendMail(from, to, subject, html);

      return "Details submitted successfully";
    } catch (error) {
      throw new DbException(error);
    }
  }
}

export default LeadRepository;
