import { getQueryManager } from "../core/dataLayes/manager";
import { Area } from "../entity/area.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

class AreaRepository {
  async getAreaBySlug(areaSlug: string) {
    try {
      const area = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .innerJoinAndSelect(Slug, "slug", "area.id = slug.sluggable_id")
        .where("slug = :areaSlug AND sluggable_type = 'Area'", { areaSlug })
        .getOne();
      return area;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async nearByAreaIds(areaId: number) {
    try {
      let metadata = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .select(["area.metadata"])
        .where("id = :areaId", { areaId })
        .getRawOne();

      if (metadata?.area_metadata) {
        let nearByAreaIds = metadata?.area_metadata?.nearby_localities?.map(
          (obj: { id: number }) => {
            return obj.id;
          }
        );

        nearByAreaIds = nearByAreaIds.filter((e) => e !== areaId);

        nearByAreaIds.push(areaId);
        return nearByAreaIds;
      }
      return [];
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getAreaById(areaId: number) {
    try {
      const areaName = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .where("id = :areaId", { areaId })
        .getOne();
      return areaName;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getAreaObjFromId(areaId: number) {
    try {
      const areaName = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .select([
          "area.name AS name",
          "slug.slug AS slug",
          "citySlug.slug AS city_slug",
        ])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = area.id AND slug.sluggable_type = 'Area'"
        )
        .innerJoin(
          Slug,
          "citySlug",
          "citySlug.sluggable_id = area.city_id AND citySlug.sluggable_type = 'City'"
        )
        .where("area.id = :areaId", { areaId })
        .getRawOne();
      return areaName;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default AreaRepository;
