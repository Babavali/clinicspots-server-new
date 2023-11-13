import { getQueryManager } from "../core/dataLayes/manager";
import { Tag } from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";

class SearchRepository {
  async searchSpecialities(keyword: string) {
    try {
      const specialities = await getQueryManager()
        .createQueryBuilder(Tag, "tag")
        .select(["tag.id AS id", "tag.name AS name"])
        .where("tag.name LIKE :keyword", { keyword: `%${keyword}%` })
        .andWhere("tag.owner_type = 'Service'")
        .getRawMany();

      return specialities;
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default SearchRepository;
