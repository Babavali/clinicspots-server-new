import { getQueryManager } from "../core/dataLayes/manager";
import { Service } from "../entity";

class ServiceRepository {
  async getService(serviceId: number) {
    const service = await getQueryManager()
      .createQueryBuilder(Service, "service")
      .where("service.id = :serviceId", { serviceId })
      .getRawOne();

    return service;
  }
}

export default ServiceRepository;
