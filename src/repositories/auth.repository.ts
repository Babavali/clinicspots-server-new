import { getQueryManager } from "../core/dataLayes/manager";
import { User } from "../entity/user.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";

class AuthRepository {
  async findUserByPhoneNumber(phone: string) {
    try {
      return getQueryManager()
        .createQueryBuilder(User, "user")
        .where("phone = :phone", { phone })
        .getOne();
    } catch (error: any) {
      throw new handleDbException(error);
    }
  }

  async storeUser(userData: User) {
    try {
      return getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(User)
        .values({
          first_name: userData.first_name,
          last_name: userData.last_name,
          phone: userData.phone,
          password: userData.password,
        })
        .updateEntity(false)
        .execute();
    } catch (error: any) {
      throw new handleDbException(error);
    }
  }
}

export default AuthRepository;
