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
}

export default AreaRepository;
