import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { User } from "../entity/user.entity";
class UserRepository {
  async findUserById(phoneNumber: string) {
    try {
      const user = await getQueryManager()
        .createQueryBuilder(User, "user")
        .select([
          "user.id AS id",
          "user.first_name AS first_name",
          "user.last_name AS last_name",
          "user.email AS email",
          "user.phone AS phone",
        ])
        .where("user.phone LIKE :phoneNumber", {
          phoneNumber: `%${phoneNumber}%`,
        })
        .getRawOne();
      return user;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async addUser(
    body: { country_code?: string; phone_number: string },
    country: { id: number }
  ) {
    try {
      return await getQueryManager()
        .createQueryBuilder(User, "user")
        .insert()
        .values({
          phone: parseInt(body.phone_number as string, 10),
          country_id: country.id,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async updateUser(body: User & { user_id: number }) {
    try {
      return await getQueryManager()
        .createQueryBuilder(User, "user")
        .update({
          first_name: body.first_name,
          last_name: body.last_name,
          email: body.email,
          updated_at: new Date(),
        })
        .where({
          id: body.user_id,
        })
        .execute();
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default UserRepository;
