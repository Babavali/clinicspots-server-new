import _ from "lodash";
import { container } from "../loaders/container";
import { User } from "../entity/user.entity";

export default class UserService {
  protected userRepo = container.cradle.userRepo;

  async getUserDetails(userId: number) {
    try {
      return this.userRepo.getUserDetails(userId);
    } catch (err) {
      throw err;
    }
  }

  async editUserDetails(userId: number, body: User) {
    try {
      return this.userRepo.editUserDetails(userId, body);
    } catch (err) {
      throw err;
    }
  }
}
