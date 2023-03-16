import nodemailer from "nodemailer";
import _ from "lodash";
import config from "../config";
import Logger from "../loaders/logger";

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
      Logger.log(error?.message);
    }
  }

  async sendMail(from, to, subject, html) {
    let mailOptions: {
      from: string;
      to: string;
      subject: string;
      html: string;
    } = {
      from: `${from}`,
      to,
      subject,
      html,
    };

    try {
      const info = await this.transporter.sendMail(mailOptions);
      return { info: this.infoDTO(info) };
    } catch (error: any) {
      Logger.log("ERROR in sendMail() => ", error.message);
    }
  }

  infoDTO(info) {
    try {
      info = _.pick(info, ["accepted", "rejected", "envelope.from"]);

      info.from = info.envelope.from;
      delete info.envelope.from;

      return info;
    } catch (error: any) {
      Logger.log(error?.message);
    }
  }
}
