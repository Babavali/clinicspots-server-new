import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import _ from "lodash";
import MessageService from "../services/message.service";
class AuthRepository {
  async sendOTP(body: { phone_number: string }) {
    try {
      const result = await MessageService.sendOTP(body.phone_number);
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default AuthRepository;
