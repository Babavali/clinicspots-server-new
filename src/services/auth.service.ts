import _ from "lodash";
import { User } from "../entity/user.entity";
import BadRequestException from "../exceptions/badRequest.exception";
import { container } from "../loaders/container";
import bcrypt from "bcrypt";
import { NotFound } from "../exceptions";
import jwt from "jsonwebtoken";
import config from "../config";

export default class AuthService {
  protected messageService = container.cradle.messageService;
  protected authRepo = container.cradle.authRepo;

  async sendOtp(body: { type: string; phone_number: string; email?: string }) {
    try {
      return this.messageService.sendOtp(body.phone_number);
    } catch (err) {
      throw err;
    }
  }

  async resendOtp(phoneNumber: string) {
    try {
      return this.messageService.resendOtp(phoneNumber);
    } catch (err) {
      throw err;
    }
  }

  async login(phoneNumber: string, otp: string) {
    try {
      const IsUserAlreadyPresent = await this.authRepo.findUserByPhoneNumber(
        phoneNumber
      );
      if (!IsUserAlreadyPresent) {
        throw new BadRequestException({
          message: "User doesn't exists",
        });
      }
      const result = await this.messageService.verifyOtp(phoneNumber, otp);
      if (result) {
        const token = jwt.sign(
          { userId: IsUserAlreadyPresent?.id },
          config.app.key!,
          {
            expiresIn: "24h",
          }
        );
        const result = _.omit(IsUserAlreadyPresent, [
          "password",
          "country_id",
          "last_email_sent_at",
          "created_at",
          "updated_at",
        ]);
        return {
          user: result,
          token,
        };
      }
    } catch (err) {
      throw err;
    }
  }

  async verification(phoneNumber: string, otp: string) {
    try {
      const result = await this.messageService.verifyOtp(phoneNumber, otp);
      if (result) {
        return true;
      }
    } catch (err) {
      throw err;
    }
  }

  async googleAuthentication(body: any) {
    try {
      if (
        body.displayName.split(" ")[0] &&
        body.displayName.split(" ")[1] &&
        body.email
      ) {
        return true;
      }
    } catch (err) {
      throw err;
    }
  }

  async userSignup(userData: User) {
    try {
      const IsUserAlreadyPresent = await this.authRepo.findUserByEmail(
        userData?.email
      );
      if (IsUserAlreadyPresent)
        throw new BadRequestException({
          message: "User is already registered",
        });
      else {
        // Encrypting password
        const salt = await bcrypt.genSalt(10);
        userData.password = await bcrypt.hash(userData?.password, salt);

        // Save new user
        await this.authRepo.storeUser(userData);
        return true;
      }
    } catch (error) {
      throw error;
    }
  }

  async userLogin(credentials: { email: string; password: string }) {
    try {
      const { email, password } = credentials;
      let User = await this.authRepo.findUserByEmail(email);

      // Check if user exists
      if (_.isNull(User)) {
        throw new NotFound({ message: "User doesn't exist" });
      }

      // Ensure that User.password is not null or undefined
      if (_.isNil(User.password)) {
        throw new Error("Email or Password is Invalid!");
      }

      // Ensure that password input by user is not null or undefined
      if (_.isNil(password)) {
        throw new BadRequestException({ message: "Password is required" });
      }

      // Check if password is correct
      const isPasswordCorrect = await bcrypt.compare(password, User.password);

      if (!isPasswordCorrect) {
        throw new BadRequestException({
          message: "Email or Password is Invalid!",
        });
      }

      // If everything is valid then send user details and token
      const token = jwt.sign({ userId: User?.id }, config.app.key!, {
        expiresIn: "24h",
      });

      const result = _.omit(User, [
        "password",
        "country_id",
        "last_email_sent_at",
        "created_at",
        "updated_at",
      ]);

      return {
        user: result,
        token,
      };
    } catch (error) {
      throw error;
    }
  }
}
