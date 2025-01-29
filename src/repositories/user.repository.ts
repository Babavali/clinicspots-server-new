import { getQueryManager } from "../core/dataLayes/manager";
import { User } from "../entity/user.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";

class UserRepository {
  async getUserDetails(userId: number) {
    try {
      return getQueryManager()
        .createQueryBuilder(User, "user")
        .where("id = :userId", { userId })
        .getRawOne();
    } catch (error: any) {
      throw new handleDbException(error);
    }
  }

  async editUserDetails(userId: number, body: User) {
    try {
      return getQueryManager()
        .createQueryBuilder()
        .update(User)
        .set({
          ...body,
        })
        .where("id = :userId", { userId })
        .execute();
    } catch (error: any) {
      throw new handleDbException(error);
    }
  }
}

export default UserRepository;
