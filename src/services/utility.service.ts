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

  async sendWhatsappTemplateMessage(body: { phone: string }) {
    const requestBody = {
      messaging_product: "whatsapp",
      to: body?.phone, // Replace with the recipient's phone number
      type: "template",
      template: {
        name: "development",
        language: {
          code: "en_US",
        },
        components: [
          {
            type: "BODY",
            parameters: [
              {
                type: "TEXT",
                text: "Hi {{1}}!\n\nThank you for asking your question on our website www.clinicspots.com.\nWe will get back with an answer for you within 24-48 hrs.\n\nThank you for your patience.\n\nRegards,\nMrigank Sachan",
              },
            ],
          },
        ],
      },
    };
    try {
      const response = await axios.post(
        "https://graph.facebook.com/v18.0/190872677450022/messages",
        requestBody,
        {
          headers: {
            Authorization: `Bearer ${config.whatsapp.access_token}`,
            "Content-Type": "application/json",
          },
        }
      );

      console.log("Message sent successfully:", response.data);
    } catch (error) {
      console.log(error);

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
