import { getQueryManager } from "../core/dataLayes/manager";
import { Area } from "../entity/area.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

class AreaRepository {
  async getAreaBySlug(areaSlug: string) {
    try {
      const AREA = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["area"])
        .innerJoin(Area, "area", "area.id = slug.sluggable_id")
        .where("slug = :areaSlug", { areaSlug })
        .andWhere("sluggable_type = 'Area'")
        .getRawOne();
      return AREA;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async nearByAreaIds(areaId: number) {
    try {
      const metadata = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .select(["area.metadata"])
        .where("id = :areaId", { areaId })
        .getRawOne();
      let nearByAreaIds = metadata?.area_metadata?.nearby_localities?.map(
        (obj: { id: number }) => {
          return obj.id;
        }
      );
      nearByAreaIds = nearByAreaIds.filter((e) => e !== areaId);

      nearByAreaIds.push(areaId);
      return nearByAreaIds;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getAreaName(areaId: number) {
    try {
      const areaName = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .select("area.name")
        .where("id = :areaId", { areaId })
        .getRawOne();
      return areaName;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default AreaRepository;
