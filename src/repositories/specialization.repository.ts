import { getQueryManager } from "../core/dataLayes/manager";
import { Specialization } from "../entity";

class SpecializationRepository {
  async getSpecialization(specId: number) {
    const specialization = await getQueryManager()
      .createQueryBuilder(Specialization, "specialization")
      .where("specialization.id = :specId", { specId })
      .getRawOne();

    return specialization;
  }
}

export default SpecializationRepository;
