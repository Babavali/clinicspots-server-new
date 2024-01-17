import _ from "lodash";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import axios from "axios";
import config from "../config";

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

  async sendWhatsappTemplateMessage(body: { phone: string; name: string }) {
    try {
      const requestBody = {
        messaging_product: "whatsapp",
        to: body?.phone, // Replace with the recipient's phone number
        type: "template",
        template: {
          name: "question_submission_1",
          language: {
            code: "en",
          },
          components: [
            {
              type: "body",
              // parameters: [
              //   {
              //     type: "button",
              //     sub_type: "url",
              //     index: 0,
              //     parameters: [
              //       {
              //         type: "text",
              //         text: "Visit Website",
              //         url: "https://www.clinicspots.com/questions",
              //       },
              //     ],
              //   },
              // ],
            },
          ],
        },
      };

      const a = await axios.post(
        `https://graph.facebook.com/v18.0/${config.whatsapp.page_id}/messages`,
        requestBody,
        {
          headers: {
            Authorization: `Bearer ${config.whatsapp.access_token}`,
            "Content-Type": "application/json",
          },
        }
      );
      console.log(a.data);
    } catch (error) {
      throw error;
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
