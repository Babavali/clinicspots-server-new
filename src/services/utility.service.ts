import _ from "lodash";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import axios from "axios";
import config from "../config";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { redisClient } from "../loaders/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import ForgotPasswordEvent from "../events/EmailEvent";
import path from "path";
import { readHTML } from "../utils/readHtml";
import Handlebars from "handlebars";

export default class UtilityService {
  protected utilityRepository = container.cradle.utilityRepository;

  async addClick(body: {
    entity_id: number;
    entity_type: string;
    city: string;
    url: string;
    button_type: string;
    city_id?: number;
  }) {
    try {
      return await this.utilityRepository.addClick(body);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async sendWhatsappTemplateMessage(body: { phone: string }) {
    try {
      const requestBody = {
        messaging_product: "whatsapp",
        to: body?.phone, // Replace with the recipient's phone number
        type: "template",
        template: {
          name: config.whatsapp.template,
          language: {
            code: "en",
          },
          components: [
            // {
            // type: "body",
            // parameters: [
            //   {
            //     type: "text",
            //     text: "Visit Website",
            //   },
            // ],
            // },
            // {
            //   type: "button",
            //   sub_type: "url",
            //   index: 0,
            //   parameters: [
            //     {
            //       type: "text",
            //       text: "Visit Website",
            //     },
            //   ],
            // },
          ],
        },
      };

      await axios.post(
        `https://graph.facebook.com/v18.0/${config.whatsapp.phone_number_id}/messages`,
        requestBody,
        {
          headers: {
            Authorization: `Bearer ${config.whatsapp.access_token}`,
            "Content-Type": "application/json",
          },
        }
      );
    } catch (error) {
      throw error;
    }
  }

  async sendEmail(body: { email: string }) {
    try {
      const htmlTemplate = readHTML(
        path.join(
          __dirname,
          "..",
          "utils",
          "emails",
          "clinicspots_question.html"
        )
      );
      const PATIENT_NAME = `User`;

      const handlebarsTemplate = Handlebars.compile(htmlTemplate);
      const replacements = { PATIENT_NAME };
      const html = handlebarsTemplate(replacements);

      const emailDetails = {
        from: `Clinicspots Support Team <${config.email.username}>`,
        to: body?.email,
        subject: "Thank you for asking your question",
        html,
      };

      new ForgotPasswordEvent(emailDetails);
    } catch (err: any) {
      throw err;
    }
  }

  async updateViewCountInRedisCache(
    entityId: number,
    entityType: string,
    viewType: string,
    xPublicUrl: string
  ) {
    try {
      const viewCount = await this.utilityRepository.getViewCount(
        entityId,
        entityType,
        viewType,
        null,
        xPublicUrl
      );

      // Incerment the view count in redis and update the same in db using cron job
      const viewCacheKey = `${REDIS_KEYS.PROFILE_VIEWS}:${ASSISTED_KEYS.ENTITY_ID}#${entityId}:${ASSISTED_KEYS.ENTITY_TYPE}#${entityType}:${ASSISTED_KEYS.VIEW_TYPE}#${viewType}:${ASSISTED_KEYS.X_PUBLIC_URL}#${xPublicUrl}`;
      console.log(await redisClient.get(viewCacheKey));

      let currentViewCount = parseInt(
        (await redisClient.get(viewCacheKey)) || viewCount?.view_count || 0,
        10
      );
      console.log({ currentViewCount });

      currentViewCount++;

      await redisClient.set(viewCacheKey, JSON.stringify(currentViewCount), {
        EX: EXPIRY.TWO_DAYS,
      });
    } catch (err) {
      throw err;
    }
  }

  async getLocationFromCoordinates(latitude: string, longitudet: string) {
    try {
      return await this.utilityRepository.getLocationFromCoordinates(
        latitude,
        longitudet
      );
    } catch (err: any) {
      throw err;
    }
  }
}
