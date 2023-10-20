import { getQueryManager } from "../core/dataLayes/manager";
import { Employee } from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";

class EmployeeRepository {
  async getEmployeeById(empId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.EMPLOYEE_OBJ}:${ASSISTED_KEYS.EMP_ID}#${empId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const employee = await getQueryManager()
          .createQueryBuilder(Employee, "emp")
          .select([
            "emp.id AS id",
            "emp.first_name AS first_name",
            "emp.last_name AS last_name",
          ])
          .where("emp.id = :empId", { empId })
          .getRawOne();

        await redisClient.set(
          `${REDIS_KEYS.EMPLOYEE_OBJ}:${ASSISTED_KEYS.EMP_ID}#${empId}`,
          JSON.stringify(employee),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );
        return employee;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default EmployeeRepository;
