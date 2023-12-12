import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { Actionables } from "../entity/actionables.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import { ENTITY } from "../utils/enums/entity.enum";
import axios from "axios";
import config from "../config";
import OpenAI from "openai";

class UtilityRepository {
  protected cityRepo = container.cradle.cityRepository;
  async addClick(body: {
    entity_id: number;
    entity_type: string;
    city: string;
    url: string;
    button_type: string;
    city_id?: number;
  }) {
    try {
      const city = await this.cityRepo.getCityByName(body?.city);
      body.city_id = city?.id;
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(Actionables)
        .values({
          entity_id: body?.entity_id,
          entity_type: _.startCase(body?.entity_type?.toLowerCase()),
          location_id: body?.city_id,
          location_type: _.startCase(ENTITY.CITY.toLowerCase()),
          url: body?.url,
          button_type: body?.button_type,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async gpt(_body) {
    try {
      const openai = new OpenAI({
        apiKey: config.open_ai.api_key,
      });

      const response = await openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content:
              "You will be provided with text, and your task is to translate it into emojis. Do not use any regular text. Do your best with emojis only.",
          },
          {
            role: "user",
            content:
              "Artificial intelligence is a technology with great promise.",
          },
        ],
        temperature: 0.8,
        max_tokens: 64,
        top_p: 1,
      });
      console.log(response);
    } catch (error: any) {
      throw handleDbException(error);
    }
  }
}

export default UtilityRepository;
