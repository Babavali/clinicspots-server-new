import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { Actionables } from "../entity/actionables.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import { ENTITY } from "../utils/enums/entity.enum";
import { String } from "aws-sdk/clients/batch";
import { Page, View } from "../entity";
import { SearchLogs } from "../entity/searchLog.entity";
import { startOfMonth, format } from "date-fns";
import axios from "axios";
import config from "../config";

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

  async getLocationFromCoordinates(latitude: string, longitude: string) {
    try {
      const result = await axios
        .get(
          `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${config.google_geocoding_api}`
        )
        .then((res) => {
          return res.data;
        })
        .catch((err) => {
          console.log(err);
        });
      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async incrementViewCount(
    entityId: number,
    entityType: String,
    type: string,
    url: string
  ) {
    try {
      const existingView = await getQueryManager()
        .createQueryBuilder(View, "view")
        .where("view.viewable_id = :entityId", { entityId })
        .andWhere("view.viewable_type = :entityType", { entityType })
        .andWhere("view.type = :type", { type })
        .andWhere("view.url = :url", { url })
        .getRawOne();
      if (!existingView) {
        await getQueryManager()
          .createQueryBuilder()
          .insert()
          .into(View)
          .values({
            viewable_id: entityId,
            viewable_type: _.startCase(entityType.toLowerCase()),
            count: 1,
            type: type,
            url: url,
            date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
            created_at: new Date(),
            updated_at: new Date(),
          })
          .updateEntity(false)
          .execute();
      } else {
        await getQueryManager()
          .createQueryBuilder()
          .update(View)
          .set({
            count: existingView.view_count + 1,
          })
          .where("viewable_id = :entityId", { entityId })
          .andWhere("viewable_type = :entityType", { entityType })
          .andWhere("type = :type", { type })
          .andWhere("url = :url", { url })
          .execute();
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getCustomDoctorsFromURLs(urls: string[]) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Page, "page")
        .select([
          "page.url AS url",
          "page.meta_data AS meta_data",
          "json_extract(page.meta_data, '$.ordered_doctors[*].id') AS ordered_doctors",
        ])
        .where("page.url IN (:...urls) OR page.url LIKE :likePattern", {
          urls,
          likePattern: `%like%`, // Replace 'like' with the actual pattern you want to search for
        })
        .getRawMany();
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
