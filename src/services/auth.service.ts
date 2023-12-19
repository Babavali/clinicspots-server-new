import _ from "lodash";
import { container } from "../loaders/container";
import MessageService from "./message.service";
class AuthService {
  protected authRepo = container.cradle.authRepository;
  protected userRepo = container.cradle.userRepository;
  protected countryRepo = container.cradle.countryRepository;

  async sendOTP(body: { country_code: string; phone_number: string }) {
    try {
      const country = await this.countryRepo.getCountryByPhoneCode(
        body?.country_code
      );
      const checkExistingUser = await this.userRepo.findUserById(
        body?.phone_number
      );
      // If user not present then save the number
      if (!checkExistingUser) {
        await this.userRepo.addUser(body, country);
      }

      return await MessageService.sendOTP(
        `+${country?.phonecode}${body?.phone_number}`
      );
    } catch (err) {
      throw err;
    }
  }

  async resendOTP(body: { country_code: string; phone_number: string }) {
    try {
      const country = await this.countryRepo.getCountryByPhoneCode(
        body?.country_code
      );
      const checkExistingUser = await this.userRepo.findUserById(
        body?.phone_number
      );
      if (!checkExistingUser) {
        await this.userRepo.addUser(body, country);
      }

      return await MessageService.resendOtp(
        `+${country?.phonecode}${body?.phone_number}`
      );
    } catch (err) {
      throw err;
    }
  }

  async validateOTP(body: {
    otp: string;
    phone_number: string;
    country_code: string;
  }) {
    try {
      const country = await this.countryRepo.getCountryByPhoneCode(
        body?.country_code
      );
      const result = await MessageService.verifyOtp(
        `+${country?.phonecode}${body?.phone_number}`,
        body?.otp
      );
      const checkExistingUser = await this.userRepo.findUserById(
        body?.phone_number
      );
      if (result && checkExistingUser) return checkExistingUser;
    } catch (err) {
      throw err;
    }
  }
}

export default AuthService;
