import Event from "./Event";
import EmailService from "../services/email.service";

type EmailData = {
  from: string;
  to: string;
  subject: string;
  html: string;
};
export default class EmailEvent extends Event {
  constructor(data: EmailData) {
    super(data);
  }

  async listener(data: EmailData) {
    try {
      const { from, to, subject, html } = data;
      const emailService = new EmailService();

      await emailService.sendMail(from, to, subject, html);
    } catch (error) {
      throw error;
    }
  }
}
