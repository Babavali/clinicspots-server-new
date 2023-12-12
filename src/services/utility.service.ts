import _ from "lodash";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";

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

  async gpt(body) {
    try {
      const result = await this.utilityRepository.gpt(body);
      return result;
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }
}
