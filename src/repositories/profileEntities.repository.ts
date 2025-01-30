import { getQueryManager } from "../core/dataLayes/manager";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";

class ProfileEntitiesRepository {
  async getProfileContent(entityType: string, entityId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder("profile_entities", "pe")
        .select(["pe.content"])
        .where("pe.entity_type = :entityType", { entityType })
        .andWhere("pe.entity_id = :entityId", { entityId })
        .getRawOne();
    } catch (error: any) {
      throw new handleDbException(error);
    }
  }
}

export default ProfileEntitiesRepository;