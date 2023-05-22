import { getQueryManager } from "../core/dataLayes/manager";
import { Employee } from "../entity";
import DbException from "../exceptions/Db.exception";

class EmployeeRepository {
  async getEmployeeById(empId: number) {
    try {
      return getQueryManager()
        .createQueryBuilder(Employee, "emp")
        .select([
          "emp.id AS id",
          "emp.first_name AS first_name",
          "emp.last_name AS last_name",
        ])
        .where("emp.id = :empId", { empId })
        .getRawOne();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default EmployeeRepository;
