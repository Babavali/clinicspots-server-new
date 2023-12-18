import _ from "lodash";
import { container } from "../loaders/container";
class AuthService {
  protected authRepo = container.cradle.authRepository;

  async sendOTP(body) {
    try {
      return await this.authRepo.sendOTP(body);
    } catch (err) {
      throw err;
    }
  }
}

export default AuthService;
