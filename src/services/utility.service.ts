import _ from "lodash";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import axios from "axios";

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

  async sendWhatsappTemplateMessage() {
    const YOUR_FACEBOOK_ACCESS_TOKEN =
      "EAAFFIdZCBHPEBOZCZCBibmr8ZBWJ6Wvdkw0KG7qqZCEQuMDvFtjGR59yEWJJosNlZAzaw9ks7ZAn4FLwPQoJvAbvaSOZAn0310CWJXkp6SXiJGWr15pqMxZAjaDm0LdQZAiG7A0YyLWnuQWXmo0kSaVG62dGDJpa26kRvpxZBMOeH5JEXATfjsaqHWwZCct4ZBbbN0IyESOAS4mJ8FKCQvEcV0p0ZD";

    // const requestBody = {
    //   messaging_product: "whatsapp",
    //   to: "919721539191", // Replace with the recipient's phone number
    //   type: "template",
    //   template: {
    //     name: "development",
    //     language: {
    //       code: "en_US",
    //     },
    //   },
    // };
    const requestBody = {
      messaging_product: "whatsapp",
      to: "+919721539191", // Replace with the recipient's phone number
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
            Authorization: `Bearer ${YOUR_FACEBOOK_ACCESS_TOKEN}`,
            "Content-Type": "application/json",
          },
        }
      );

      console.log("Message sent successfully:", response.data);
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
