import axios from "axios";
import { getQueryManager } from "../core/dataLayes/manager";
import { Country, LeadRecord } from "../entity";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
import { PatientAccount } from "../entity/patientAccounts";
import { PatientLead } from "../entity/patientLeads";
import { container } from "../loaders/container";
import EmailService from "./email.service";
import { curly } from "node-libcurl";
import config from "../config";
import Logger from "../loaders/logger";
const querystring = require("querystring");
enum CITY {
  NAVI_MUMBAI = "Navi Mumbai",
  CHENNAI = "Chennai",
  HYDERABAD = "Hyderabad",
  BANGALORE = "Bangalore",
  DELHI = "Delhi",
}

enum CITYID {
  "Navi Mumbai" = 6392,
  Chennai = 1,
  Hyderabad = 12,
  Bangalore = 3015,
  Delhi = 2741,
  Mumbai = 3989,
}
class LeadService {
  protected doctorRepo = container.cradle.doctorRepo;
  protected leadRepo = container.cradle.leadRepository;
  protected serviceRepo = container.cradle.serviceRepository;
  protected specializationRepo = container.cradle.specializationRepo;

  async addLead(
    body: LeadRecord & {
      lead_contact_country: string;
      lead_source_url: string;
      service: number;
      specialization: number;
      lead_form_position: string;
      category_id: number;
      is_reserved: number;
    }
  ) {
    try {
      let promiseArr: any = [];

      const country = await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select([
          "country.id AS id",
          "country.name AS name",
          "country.phonecode AS phonecode",
        ])
        .where("country.code = :code", {
          code: body?.lead_contact_country,
        })
        .getRawOne();

      const urlsFromWhereToShareLeadsToApollo = {
        "https://www.clinicspots.com/hospitals/navi-mumbai": CITY.NAVI_MUMBAI,
        "https://www.clinicspots.com/hospitals/chennai": CITY.CHENNAI,
        "https://www.clinicspots.com/hospitals/hyderabad": CITY.HYDERABAD,
        "https://www.clinicspots.com/hospitals/bangalore": CITY.BANGALORE,
        "https://www.clinicspots.com/hospitals/delhi": CITY.DELHI,
        "https://www.clinicspots.com/hospitals/heart/navi-mumbai":
          CITY.NAVI_MUMBAI,
        "https://www.clinicspots.com/hospitals/cancer/navi-mumbai":
          CITY.NAVI_MUMBAI,
        "https://www.clinicspots.com/hospitals/neurosurgery-treatment/navi-mumbai":
          CITY.NAVI_MUMBAI,
        "https://www.clinicspots.com/hospitals/orthopedic/navi-mumbai":
          CITY.NAVI_MUMBAI,
        "https://www.clinicspots.com/hospitals/heart/delhi": CITY.DELHI,
        "https://www.clinicspots.com/hospitals/cancer/delhi": CITY.DELHI,
        "https://www.clinicspots.com/hospitals/neurosurgery-treatment/delhi":
          CITY.DELHI,
        "https://www.clinicspots.com/hospitals/orthopedic/delhi": CITY.DELHI,
        "https://www.clinicspots.com/hospitals/heart/bangalore": CITY.BANGALORE,
        "https://www.clinicspots.com/hospitals/cancer/bangalore":
          CITY.BANGALORE,
        "https://www.clinicspots.com/hospitals/neurosurgery-treatment/bangalore":
          CITY.BANGALORE,
        "https://www.clinicspots.com/hospitals/orthopedic/bangalore":
          CITY.BANGALORE,
        "https://www.clinicspots.com/hospitals/heart/hyderabad": CITY.HYDERABAD,
        "https://www.clinicspots.com/hospitals/cancer/hyderabad":
          CITY.HYDERABAD,
        "https://www.clinicspots.com/hospitals/neurosurgery-treatment/hyderabad":
          CITY.HYDERABAD,
        "https://www.clinicspots.com/hospitals/orthopedic/hyderabad":
          CITY.HYDERABAD,
        "https://www.clinicspots.com/hospitals/heart/chennai": CITY.CHENNAI,
        "https://www.clinicspots.com/hospitals/cancer/chennai": CITY.CHENNAI,
        "https://www.clinicspots.com/hospitals/neurosurgery-treatment/chennai":
          CITY.CHENNAI,
        "https://www.clinicspots.com/hospitals/orthopedic/chennai":
          CITY.CHENNAI,
      };
      if (
        Object.keys(urlsFromWhereToShareLeadsToApollo).includes(
          body.lead_source_url
        )
      ) {
        //setting is_reserved = true so nobody from our internal sales team can access this lead
        body.is_reserved = 1;

        if (
          process.env.NODE_ENV === "production" &&
          body?.lead_form_position === "LISTING_POS_FIRST"
        ) {
          const apolloPayload = {
            Name: body.lead_name,
            Email: body.lead_email,
            // all leads are domestic so we are splicing the (+91) code from contact number
            countryCode: country?.phonecode,
            Mobile: body.lead_contact.slice(3, 13),
            comments: body.message,
            specialityId: 0,
            specialityName: "",
            CityName: urlsFromWhereToShareLeadsToApollo[body?.lead_source_url],
            Cityid:
              CITYID[
                `${urlsFromWhereToShareLeadsToApollo[body?.lead_source_url]}`
              ],
            CountryId: "",
            CountryName: country?.name,
            LeadSource: "Clinicspots",
            LeadSourceURL: body.lead_source_url,
            utm_campaign: "",
            utm_adgroup: "",
            utm_term: "",
            device: "",
            matchtype: "",
            feeditemid: "",
            targetid: "",
            network: "",
            placement: "",
            adposition: "",
            sitelink: "",
            creative: "",
            utm_content: "",
            utm_source: "",
            utm_medium: "",
            utm_id: "",
          };
          console.log(apolloPayload);

          await axios
            .post(
              "https://uatapiservices.askapollo.com/api/Campaign/SaveLandingCampaignLeadInfoV2",
              apolloPayload,
              {
                headers: {
                  xauthtoken: config.apollo_x_auth_token,
                },
              }
            )
            .then((res) => {
              Logger.info(res);
            })
            .catch((err) => {
              Logger.fatal(err);
            });
        }
      }
      const LeadRecord = await this.leadRepo.addLeadRecord(body, country);
      body.country_id = country?.id ? country.id : null;
      let category;
      if (body.specialization_id) {
        category = await this.specializationRepo.getSpecializationCategory(
          body.specialization_id
        );
      }
      if (!category) {
        category = await this.serviceRepo.getServiceCategory(body.service_id);
      }
      body.category_id = category?.category_id;
      const lead = await this.leadRepo.addLead(body);
      const patientAccount = await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(PatientAccount)
        .values({
          name: body?.lead_name,
          // @ts-ignore
          gender: null,
          //@ts-ignore
          birth_date: null,
          //@ts-ignore
          address: null,
          //@ts-ignore
          postal_code: null,
          country_id: body.country_id,
          //@ts-ignore
          state_id: null,
          //@ts-ignore
          city_id: null,
        })
        .updateEntity(false)
        .execute();
      promiseArr.push(LeadRecord, lead);

      /** Linking partner with patient lead */
      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(PatientLead)
        .values({
          lead_id: lead?.raw?.insertId,
          patient_id: patientAccount?.raw?.insertId,
          //@ts-ignore
          sales_emp_id: null,
          //@ts-ignore
          partner_id: null,
        })
        .updateEntity(false)
        .execute();

      if (LeadRecord) {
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
          form_position: body?.lead_form_position,
          seo_ppc_flag: 0,
          submit: "submit",
          api_auth_token: "PS14RxJeLAUv",
        };

        const data = curly.post(
          "https://sales.clinicspots.com/new_system_insert_lead_api.php?",
          {
            postFields: querystring.stringify(payload),
            CONNECTTIMEOUT: 10,
            SSL_VERIFYHOST: false,
            SSL_VERIFYPEER: false,
          }
        );

        promiseArr.push(data);

        const res = await Promise.all(promiseArr);

        return {
          legacy_system: Boolean(res[2]),
          current_system: Boolean(res[0]?.raw?.affectedRows),
        };
      }

      return {
        legacy_system: "Error in saving data in 3rd party service.",
        current_system: "Error in saving data in 3rd party service.",
      };
    } catch (err) {
      throw err;
    }
  }

  async addDoctorLead(body: DoctorLeadRecord & { lead_form_position: string }) {
    try {
      let promiseArr: any = [];

      const lead = await this.leadRepo.addDoctorLead(body);

      if (lead) {
        const payload = {
          name: body?.name,
          email: body?.email,
          phone: body?.phone,
          message: body?.message,
          source: body?.source,
          form_position: body?.lead_form_position,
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
          Message: ${body?.message}<br>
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
          Message: ${body?.message}<br>
          Thank You.`;

        const email = emailService.sendMail(from, to, subject, html);
        promiseArr.push(email);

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

        const res = await Promise.all(promiseArr);

        return {
          legacy_system: Boolean(res[1]),
          current_system: Boolean(res[0]),
        };
      }
      return {
        legacy_system: "Error in saving data in 3rd party service.",
        current_system: "Error in saving data in 3rd party service.",
      };
    } catch (err) {
      throw err;
    }
  }

  async addPartnerLead(
    body: PartnerLeadRecord & { lead_form_position: string }
  ) {
    try {
      let promiseArr: any = [];

      await this.leadRepo.addPartnerLead(body);

      const emailService1 = new EmailService();
      const from1 = "support@clinicspots.com";
      const to1 = "support@clinicspots.com";
      const subject1 = "Hey! I'm interested in partnering with ClinicSpots.";
      const html1 = `A new user has shown an interest in partnering with us, please kindly get back to them..<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body?.message}<br>
        Thank You.`;

      const email = emailService1.sendMail(from1, to1, subject1, html1);
      promiseArr.push(email);

      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "tech@digicores.com";
      const subject = "Hey! I'm interested in partnering with ClinicSpots.";
      const html = `A new user has shown an interest in partnering with us, please kindly get back to them..<br>
        Below are the details submitted by the user.<br>
        Name: ${body.name}<br>
        Phone No: ${body.phone}<br>
        Email: ${body.email}<br>
        Message: ${body?.message}<br>
        Thank You.`;

      const email1 = emailService.sendMail(from, to, subject, html);
      promiseArr.push(email1);
      await Promise.all(promiseArr);

      return "Details submitted successfully";
    } catch (err) {
      throw err;
    }
  }

  async addContactUsLead(
    body: ContactUsLeadRecord & { lead_form_position: string }
  ) {
    try {
      let promiseArr: any = [];
      await this.leadRepo.addContactUsLead(body);
      const emailService1 = new EmailService();
      const from1 = "support@clinicspots.com";
      const to1 = "support@clinicspots.com";
      const subject1 = "Hey! someone enquired through ContactUs Page.";
      const html1 = `A new user has submitted a query, please kindly get back to them.<br>
      Below are the details submitted by the user.<br>
      Name: ${body.name}<br>
      Phone No: ${body.phone}<br>
      Email: ${body.email}<br>
      Message: ${body?.message}<br>
      Thank You.`;

      const email = emailService1.sendMail(from1, to1, subject1, html1);
      promiseArr.push(email);

      const emailService = new EmailService();
      const from = "support@clinicspots.com";
      const to = "tech@digicores.com";
      const subject = "Hey! someone enquired through ContactUs Page.";
      const html = `A new user has submitted a query, please kindly get back to them.<br>
      Below are the details submitted by the user.<br>
      Name: ${body.name}<br>
      Phone No: ${body.phone}<br>
      Email: ${body.email}<br>
      Message: ${body?.message}<br>
      Thank You.`;

      const email1 = emailService.sendMail(from, to, subject, html);
      promiseArr.push(email1);
      await Promise.all(promiseArr);

      return "Details submitted successfully";
    } catch (err) {
      throw err;
    }
  }
}

export default LeadService;
