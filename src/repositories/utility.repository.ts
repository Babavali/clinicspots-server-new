import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { Actionables } from "../entity/actionables.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import { ENTITY } from "../utils/enums/entity.enum";
import { String } from "aws-sdk/clients/batch";
import { View } from "../entity";
import { SearchLogs } from "../entity/searchLog.entity";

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

  async incrementViewCount(entityId: number, entityType: String, type: string) {
    try {
      if (entityId) {
        await getQueryManager()
          .createQueryBuilder()
          .insert()
          .into(View)
          .values({
            viewable_id: entityId,
            viewable_type: _.startCase(entityType.toLowerCase()),
            count: 1,
            type: type,
            viewed_at: new Date(),
            created_at: new Date(),
            updated_at: new Date(),
          })
          .updateEntity(false)
          .execute();
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getCustomDoctorsFromURLs(urls: string[]) {
    try {
      console.log(urls);
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getViewCount(entityId: number, entityType: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(View, "view")
        .select(["SUM(view.count) AS view_count"])
        .where("view.viewable_id = :entityId", { entityId })
        .andWhere("view.viewable_type = :entityType", { entityType })
        .getRawOne();
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async storeSearchLog(searchString: string, searchType: string) {
    try {
      await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(SearchLogs)
        .values({
          search_string: searchString,
          search_type: _.startCase(searchType.toLowerCase()),
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
    } catch (err: any) {
      handleDbException(err);
    }
  }
}

export default UtilityRepository;
