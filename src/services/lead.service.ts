import axios from "axios";
import { LeadRecord } from "../entity";
import { ContactUsLeadRecord } from "../entity/contactUsLeadRecord.entity";
import { DoctorLeadRecord } from "../entity/doctorLeadRecord.entity";
import { PartnerLeadRecord } from "../entity/partnerLeadRecord.entity";
import { container } from "../loaders/container";
import EmailService from "./email.service";
import config from "../config";
import Logger from "../loaders/logger";
import { getQueryManager } from "../core/dataLayes/manager";
import { Counter } from "../entity/counter.entity";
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
  protected cityRepo = container.cradle.cityRepository;
  protected countryRepo = container.cradle.countryRepository;

  protected messageBroker = container.cradle.messageBroker;

  async addLead(
    body: LeadRecord & {
      lead_country_code: string;
      lead_city: string;
      source_url: string;
      service: number;
      specialization: number;
      form_position: string;
      category_id: number;
      page_title: string;
      is_reserved: number;
      doctor_id?: number;
    }
  ) {
    try {
      const country = await this.countryRepo.getCountryByPhoneCode(
        body?.lead_country_code
      );

      const city = await this.cityRepo.getCityByName(body?.lead_city);
      if (!city?.id) {
        Logger.warn(`City not found: ${body?.lead_city}`);
      }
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
        Object.keys(urlsFromWhereToShareLeadsToApollo).includes(body.source_url)
      ) {
        //setting is_reserved = true so nobody from our internal sales team can access this lead
        body.is_reserved = 1;

        if (
          process.env.NODE_ENV === "production" &&
          body?.form_position === "LISTING_POS_FIRST"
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
            CityName: urlsFromWhereToShareLeadsToApollo[body?.source_url],
            Cityid:
              CITYID[`${urlsFromWhereToShareLeadsToApollo[body?.source_url]}`],
            CountryId: "",
            CountryName: country?.name,
            LeadSource: "Clinicspots",
            LeadSourceURL: body.source_url,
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

          await axios
            .post(
              `${config.apollo.base_url}/api/Campaign/SaveLandingCampaignLeadInfoV2`,
              apolloPayload,
              {
                headers: {
                  xauthtoken: config.apollo.x_auth_token,
                },
              }
            )
            .then((res) => {
              Logger.debug(res);
            })
            .catch((err) => {
              Logger.alert(err);
            });
        }
      }

      const dentalTurkeyLinks = [
        "https://www.clinicspots.com/hospitals/dental-treatement/turkey",
        "https://www.clinicspots.com/cost/dental-crowns/turkey",
        "https://www.clinicspots.com/cost/blepharoplasty/turkey",
        "https://www.clinicspots.com/blog/12-best-dental-clinics-in-turkey-updated-2022",
        "https://www.clinicspots.com/blog/dental-crown-in-turkey-complete-guide-on-cost-and-clinics",
        "https://www.clinicspots.com/blog/dental-implants-in-turkey-cost-comparison-and-clinics",
        "https://www.clinicspots.com/cost/teeth-whitening/turkey",
        "https://www.clinicspots.com/dentist/turkey",
      ];

      if (
        dentalTurkeyLinks.includes(body?.source_url) &&
        process.env.NODE_ENV === "production"
      ) {
        const customerEmail = "clinicprimeistanbul@gmail.com";
        const leadService = new EmailService();
        const from = "support@clinicspots.info";
        const to = customerEmail;
        const subject = "Hey! you just got a lead";
        const html = `A new lead has been received, please kindly get back to the enquirer.<br>
            Below are the details submitted by the enquirer.<br>
            <br>
            Name: ${body.lead_name}<br>
            Phone No: ${body.lead_contact}<br>
            Email: ${body.lead_email}<br>
            Country: ${country?.name}<br>
            City: ${body.lead_city}<br>
            Message: ${body?.message}<br>
            <br>
            Thank You,<br>
            Team ClinicSpots`;

        const isCounterPresent = await getQueryManager()
          .createQueryBuilder(Counter, "counter")
          .where(
            "MONTH(created_at) = MONTH(now()) AND YEAR(created_at) = YEAR(now())"
          )
          .andWhere("identifier = :customerEmail", {
            customerEmail,
          })
          .andWhere("type = 'Lead'")
          .getOne();

        if (
          !isCounterPresent ||
          (isCounterPresent && isCounterPresent.count < 50)
        ) {
          await leadService
            .sendMail(from, to, subject, html)
            .then(async (_res) => {
              if (!isCounterPresent) {
                await getQueryManager()
                  .createQueryBuilder()
                  .insert()
                  .into(Counter)
                  .values({
                    count: 1,
                    identifier: customerEmail,
                    type: "Lead",
                    //@ts-ignore
                    meta_data: { leadSharingCountry: "Turkey" },
                    created_at: new Date(),
                    updated_at: new Date(),
                  })
                  .updateEntity(false)
                  .execute();
              } else {
                await getQueryManager()
                  .createQueryBuilder()
                  .update(Counter)
                  .set({
                    count: isCounterPresent.count + 1,
                    updated_at: new Date(),
                  })
                  .where("id = :id", { id: isCounterPresent.id })
                  .execute();
              }
              Logger.debug("EMAIL SENT");
              body.is_reserved = 1;
            })
            .catch((err) => {
              Logger.alert("ERROR", err);
            });
        }
      }

      if (body.category_id === 10 || body.category_id === 11) {
        const turkeyLocations = [
          "ankara",
          "istanbul",
          "bursa",
          "antalya",
          "izmir",
          "turkey",
        ];
        let flag = 0;
        const urlWords = body?.source_url.toLowerCase().split(/\W+/);
        for (let word of urlWords) {
          if (turkeyLocations.includes(word)) {
            flag = 1;
          }
        }
        if (flag === 1 && process.env.NODE_ENV === "production") {
          const customerEmail = "alper.dentafly@gmail.com";
          const cc = "mrigank@clinicspots.com";
          const leadService = new EmailService();
          const from = "support@clinicspots.info";
          const to = customerEmail;
          const subject = "Hey! you just got a lead";
          const html = `Hello doctor!!<br>
            You have received a new enquiry from ClinicSpots. Kindly connect with the enquirer as soon as possible.<br>
            Below are the details submitted by the enquirer:<br>
            <br>
            Name: ${body.lead_name}<br>
            Phone No: ${body.lead_contact}<br>
            Email: ${body.lead_email}<br>
            Country: ${country?.name}<br>
            City: ${body.lead_city}<br>
            Message: ${body?.message}<br>
            <br>
            Thank You,<br>
            Team ClinicSpots`;

          const isCounterPresent = await getQueryManager()
            .createQueryBuilder(Counter, "counter")
            .where(
              "MONTH(created_at) = MONTH(now()) AND YEAR(created_at) = YEAR(now())"
            )
            .andWhere("identifier = :customerEmail", {
              customerEmail,
            })
            .andWhere("type = 'Lead'")
            .getOne();

          if (
            !isCounterPresent ||
            (isCounterPresent && isCounterPresent.count < 50)
          ) {
            await leadService
              .sendMail(from, to, subject, html, null, cc)
              .then(async (_res) => {
                if (!isCounterPresent) {
                  await getQueryManager()
                    .createQueryBuilder()
                    .insert()
                    .into(Counter)
                    .values({
                      count: 1,
                      identifier: customerEmail,
                      type: "Lead",
                      //@ts-ignore
                      meta_data: { leadSharingCountry: "Turkey" },
                      created_at: new Date(),
                      updated_at: new Date(),
                    })
                    .updateEntity(false)
                    .execute();
                } else {
                  await getQueryManager()
                    .createQueryBuilder()
                    .update(Counter)
                    .set({
                      count: isCounterPresent.count + 1,
                      updated_at: new Date(),
                    })
                    .where("id = :id", { id: isCounterPresent.id })
                    .execute();
                }
                Logger.debug("EMAIL SENT");
                body.is_reserved = 1;
              })
              .catch((err) => {
                Logger.alert("ERROR", err);
              });
          }
        }
      }

      const MessageAttributes = {
        leadSource: {
          DataType: "String",
          StringValue: body?.lead_source || "WEB_SEO",
        },
        creation_date: {
          DataType: "String",
          StringValue: new Date().toISOString(),
        },
      };
      await this.messageBroker.sendMessage(body, MessageAttributes);
      // TODO (To be deleted)
      // await axios
      //   .post(`${config.clead_backend_url}/web-seo/add-lead`, body)
      //   .catch((err) => {
      //     Logger.fatal(err);
      //   });
      // await getQueryManager()
      //   .createQueryBuilder()
      //   .insert()
      //   .into(LeadRecord)
      //   .values({
      //     lead_name: body?.lead_name,
      //     lead_source: body?.lead_source || "WEB_SEO",
      //     lead_email: body?.lead_email,
      //     country_id: country?.id,
      //     lead_country: country?.name,
      //     lead_contact: body?.lead_contact,
      //     message: body?.message,
      //     lead_type_flag: 1,
      //     form_position: body?.form_position,
      //     service_id: body?.service,
      //     specialization_id: body?.specialization,
      //     doctor_id: body?.doctor_id,
      //     created_at: new Date(),
      //     updated_at: new Date(),
      //   })
      //   .updateEntity(false)
      //   .execute();
      return true;
    } catch (err) {
      throw err;
    }
  }

  async addDoctorLead(
    body: DoctorLeadRecord & { form_position: string; city: string }
  ) {
    try {
      const ifLeadAlreadyPresent = await this.leadRepo.checkDuplicateDoctorLead(
        body
      );
      if (ifLeadAlreadyPresent) {
        return {
          legacy_system: false,
          current_system: false,
          message: "Duplicate Doctor Lead",
        };
      }
      let promiseArr: any = [];
      const city = await this.cityRepo.getCityByName(body?.city);
      body.city_id = city?.id;
      if (!city?.id) {
        Logger.warn(`City not found: ${body?.city}`);
      }

      const lead = await this.leadRepo.addDoctorLead(body, city?.id);

      if (lead) {
        // const payload = {
        //   name: body?.name,
        //   email: body?.email,
        //   phone: body?.phone,
        //   message: body?.message,
        //   source: body?.source || "WEB_SEO",
        //   form_position: body?.form_position,
        //   submit: "submit",
        //   api_auth_token: "PS14RxJeLAUv",
        // };

        // const data = curly.post(
        //   "https://sales.clinicspots.com/new_system_doctor_lead_api.php?",
        //   {
        //     postFields: querystring.stringify(payload),
        //     CONNECTTIMEOUT: 10,
        //     SSL_VERIFYHOST: false,
        //     SSL_VERIFYPEER: false,
        //   }
        // );

        // promiseArr.push(data);
        //Email sent to support and tech email ids.

        const emailService = new EmailService();
        const from = "support@clinicspots.info";
        const to = "contribution@clinicspots.com";
        const subject = "Hey! someone enquired through Add doctor Page.";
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
          current_system: Boolean(res[0]),
        };
      }
      return {
        current_system: "Error in saving data in 3rd party service.",
      };
    } catch (err) {
      throw err;
    }
  }

  async addPartnerLead(
    body: PartnerLeadRecord & { form_position: string; city: string }
  ) {
    try {
      const ifLeadAlreadyPresent =
        await this.leadRepo.checkDuplicatePartnerLead(body);
      if (ifLeadAlreadyPresent) {
        return {
          legacy_system: false,
          current_system: false,
          message: "Duplicate Partner Lead",
        };
      }
      const city = await this.cityRepo.getCityByName(body?.city);

      if (!city?.id) {
        Logger.warn(`City not found: ${body?.city}`);
      }

      let promiseArr: any = [];
      body.city_id = city?.id;

      if (!city?.id) {
        Logger.warn(`City not found: ${body?.city}`);
      }

      await this.leadRepo.addPartnerLead(body);

      const emailService1 = new EmailService();
      const from1 = "support@clinicspots.info";
      const to1 = "contribution@clinicspots.com";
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
      await Promise.all(promiseArr);

      return "Details submitted successfully";
    } catch (err) {
      throw err;
    }
  }

  async addContactUsLead(
    body: ContactUsLeadRecord & { form_position: string; city: string }
  ) {
    try {
      const city = await this.cityRepo.getCityByName(body?.city);
      if (!city?.id) {
        Logger.warn(`City not found: ${body?.city}`);
      }
      body.city_id = city?.id;

      let promiseArr: any = [];
      await this.leadRepo.addContactUsLead(body);
      const emailService1 = new EmailService();
      const from1 = "support@clinicspots.info";
      const to1 = "contribution@clinicspots.com";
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
      const from = "support@clinicspots.info";
      const to = "enquire@clinicspots.com";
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
