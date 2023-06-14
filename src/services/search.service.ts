const algoliasearch = require("algoliasearch");
import config from "../config";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";

export default class SearchService {
  protected serviceRepo = container.cradle.serviceRepository;

  async search(keyword: string) {
    // Connect and authenticate with your Algolia app
    const client = algoliasearch(
      config.algolia.appId,
      config.algolia.searchKey
    );

    const index = client.initIndex("search_all_entities");

    return index
      .search(keyword, {
        attributesToRetrieve: [
          "name",
          "city",
          "country",
          "url",
          "type",
          "mysql_id",
        ],
        hitsPerPage: 10,
      })
      .then(({ hits }) => {
        return hits.map((hit) => {
          return {
            name: hit.name,
            city: hit.city,
            country: hit.country,
            url: hit.url,
            type: hit.type,
            mysql_id: hit.mysql_id,
          };
        });
      })
      .catch((err: any) => {
        Logger.error(err);
      });
  }

  async searchServices(keyword: string) {
    try {
      return this.serviceRepo.searchServices(keyword);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }
}
