import { appendFileSync, writeFileSync } from "fs";
import fs from "fs";
import EmailService from "../services/email.service";
import { container } from "../loaders/container";
import _ from "lodash";
import moment from "moment";

const Users = (
  name,
  phone,
  email,
  message,
  source_url,
  category,
  specialization,
  service,
  country_name,
  city_name,
  created_at
) => {
  // Remove special characters from the body
  const sanitizedName = name.replaceAll(/[,]/g, " ").trim();
  const sanitizedPhone = phone.replaceAll(/[,]/g, " ").trim();
  const sanitizedEmail = email.replaceAll(/[,]/g, " ").trim();
  const sanitizedMessage = message.replaceAll(/[,]/g, " ").trim();
  const sanitizedSourceUrl = source_url.replaceAll(/[,]/g, " ").trim();
  const csv = `${sanitizedName},${sanitizedPhone},${sanitizedEmail},${sanitizedMessage},${sanitizedSourceUrl},${category},${specialization},${service},${country_name},${city_name},${created_at}\n`; // Construct a CSV row
  try {
    appendFileSync("./leads.csv", csv); // Append the CSV row to the file
  } catch (error) {
    console.log(error);
  }
};

function sendMail() {
  const emailService = new EmailService();
  const from = "support@clinicspots.info";
  const to = "vishal@allohealth.care";
  const cc = "gg@allohealth.care";

  // Get the current date and format it as YYYY-MM-DD
  const currentDate = new Date().toISOString().slice(0, 10);

  // Append the current date to the subject
  const subject = `Leads for ${currentDate}`;

  const html = `Here are your leads in CSV format.`;
  const attachment = [
    {
      filename: "leads.csv",
      content: fs.createReadStream("./leads.csv"), // Path to your CSV file
    },
  ];

  emailService.sendMail(from, to, subject, html, attachment, cc);
}

export async function sendAlloHealthLeads() {
  try {
    const doctorService = container.cradle.doctorService;
    const filteringObj = {
      lead_date_from: moment().utc().startOf("day").toISOString(),
      lead_date_to: moment().utc().endOf("day").toISOString(),
    };
    const leadsData1 = await doctorService.getDoctorLeadDistribution(
      "d2732efd-effc-412e-8abf-87e8b1f7ee99",
      filteringObj,
      undefined
    );
    const leadsData2 = await doctorService.getDoctorLeadDistribution(
      "f8993a18-232f-43ab-b42e-341ba8d835c8",
      filteringObj,
      undefined
    );
    const leadsData3 = await doctorService.getDoctorLeadDistribution(
      "d3dfeaeb-8c90-454e-98c9-bfb9e2f715c7",
      filteringObj,
      undefined
    );
    const leadsData4 = await doctorService.getDoctorLeadDistribution(
      "04e6b962-946e-4f04-a8db-f7ebb31ccb58",
      filteringObj,
      undefined
    );
    const leadsData5 = await doctorService.getDoctorLeadDistribution(
      "30b10493-9bc3-4b03-9446-5b9c73a04043",
      filteringObj,
      undefined
    );
    const leadsData6 = await doctorService.getDoctorLeadDistribution(
      "9ce3eb47-6b3f-4ebb-b9b2-6442444e99b2",
      filteringObj,
      undefined
    );
    const leadsData7 = await doctorService.getDoctorLeadDistribution(
      "0d842dce-b29a-47c0-b0e6-49580e0060ac",
      filteringObj,
      undefined
    );
    const leadsData8 = await doctorService.getDoctorLeadDistribution(
      "068a9fa1-3778-4af9-876a-94fba7eb4ce6",
      filteringObj,
      undefined
    );
    let leads = [
      ...leadsData1,
      ...leadsData2,
      ...leadsData3,
      ...leadsData4,
      ...leadsData5,
      ...leadsData6,
      ...leadsData7,
      ...leadsData8,
    ];
    leads = _.uniqBy(leads, "id");

    if (leads.length > 0) {
      // Ensure the file exists and is truncated
      writeFileSync("./leads.csv", "");

      leads.forEach((lead) => {
        const {
          name,
          phone,
          email,
          message,
          source_url,
          category,
          specialization,
          service,
          country_name,
          city_name,
          created_at,
        } = lead;
        Users(
          name,
          phone,
          email,
          message,
          source_url,
          category,
          specialization,
          service,
          country_name,
          city_name,
          created_at
        );
      });

      // console.log("CSV creation successful!");
      sendMail();
    }
  } catch (error) {
    console.log("Error fetching or processing data:", error);
  }
}
