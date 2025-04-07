import nodemailer from "nodemailer";
import _ from "lodash";
import config from "../config";
export default class EmailService {
  transporter: any;
  constructor() {
    this.transporter = nodemailer.createTransport({
      // @ts-ignore: Unreachable code error
      host: config.email.host,
      port: config.email.port,
      secure: false,
      auth: {
        user: config.email.username,
        pass: config.email.password,
      },
      // requireTLS: true,
      tls: {
        // do not fail on invalid certs
        rejectUnauthorized: false,
      },
    });
  }

  async verifyConnection() {
    try {
      await this.transporter.verify();
      return { success: true };
    } catch (error: any) {
      throw error;
    }
  }

  async sendMail(from, to, subject, html, attachment?, cc?) {
    let mailOptions = {
      from: from,
      to: to,
      cc: cc || "",
      subject: subject,
      html: html,
      attachments: attachment, // Pass the attachments array directly
    };

    try {
      const info = await this.transporter.sendMail(mailOptions);
      // console.log("Mail sent");
      return { info: this.infoDTO(info) };
    } catch (error: any) {
      throw error;
    }
  }

  infoDTO(info) {
    try {
      info = _.pick(info, ["accepted", "rejected", "envelope.from"]);

      info.from = info.envelope.from;
      delete info.envelope.from;

      return info;
    } catch (error: any) {
      throw error;
    }
  }
}
