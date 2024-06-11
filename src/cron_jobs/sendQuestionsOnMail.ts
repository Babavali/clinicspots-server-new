import { appendFileSync, writeFileSync } from "fs";
import fs from "fs";
import { getQueryManager } from "../core/dataLayes/manager";
import { Question } from "../entity";
import moment from "moment";
import EmailService from "../services/email.service";

const Users = (id, body, created_at) => {
  // Remove special characters from the body
  const sanitizedBody = body
    .replace(/[^\w\s]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const csv = `${id},${sanitizedBody},${created_at}\n`; // Construct a CSV row
  try {
    appendFileSync("./questions.csv", csv); // Append the CSV row to the file
  } catch (error) {
    console.log(error);
  }
};

function sendMail() {
  const emailService = new EmailService();
  const from = "support@clinicspots.info";
  const to = "mrigank@clinicspots.com";
  const cc = "priyanka@clinicspots.com";

  // Get the current date and format it as YYYY-MM-DD
  const currentDate = new Date().toISOString().slice(0, 10);

  // Append the current date to the subject
  const subject = `Questions for ${currentDate}`;

  const html = `Here are your questions in CSV format.`;
  const attachment = [
    {
      filename: "questions.csv",
      content: fs.createReadStream("./questions.csv"), // Path to your CSV file
    },
  ];

  emailService.sendMail(from, to, subject, html, attachment, cc);
}

export async function sendQuestionsOnMail() {
  try {
    const yesterdayStart = moment()
      .subtract(1, "day")
      .startOf("day")
      .format("YYYY-MM-DD HH:mm:ss");
    const yesterdayEnd = moment()
      .subtract(1, "day")
      .endOf("day")
      .format("YYYY-MM-DD HH:mm:ss");

    const questions = await getQueryManager()
      .createQueryBuilder(Question, "question")
      .select([
        "question.id AS id",
        "question.body AS body",
        "question.created_at AS created_at",
      ])
      .where("question.created_at >= :startDate", {
        startDate: yesterdayStart,
      })
      .andWhere("question.created_at <= :endDate", {
        endDate: yesterdayEnd,
      })
      .getRawMany();

    // Ensure the file exists and is truncated
    writeFileSync("./questions.csv", "");

    questions.forEach((question) => {
      const { id, body, created_at } = question;
      Users(id, body, created_at);
    });

    console.log("CSV creation successful!");
    sendMail();
  } catch (error) {
    console.log("Error fetching or processing data:", error);
  }
}
