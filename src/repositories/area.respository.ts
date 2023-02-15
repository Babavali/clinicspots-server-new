import { getQueryManager } from "../core/dataLayes/manager";
import { Area } from "../entity/area.entity";
import { Slug } from "../entity/slug.entity";

class AreaRepository {
  async getAreaBySlug(areaSlug: string) {
    const AREA = await getQueryManager()
      .createQueryBuilder(Slug, "slug")
      .select(["area"])
      .innerJoin(Area, "area", "area.id = slug.sluggable_id")
      .where("slug = :areaSlug", { areaSlug })
      .andWhere("sluggable_type = 'Area'")
      .getRawOne();
    return AREA;
  }

  async nearByAreaIds(areaId: number) {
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
  }

  async getAreaName(areaId: number) {
    const areaName = await getQueryManager()
      .createQueryBuilder(Area, "area")
      .select("area.name")
      .where("id = :areaId", { areaId })
      .getRawOne();
    return areaName;
  }
}

export default AreaRepository;
