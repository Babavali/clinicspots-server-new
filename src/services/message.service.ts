import axios from "axios";
import config from "../config";
import CredentialException from "../exceptions/credentials.exception";
export default class MessageService {
  private static signupTemplateId = "62751321237ad945ae2bd88b";

  public static async sendOTP(userNumber: string) {
    const otpExp = 2; // time in minutes

    const result = await axios
      .get("https://api.msg91.com/api/v5/otp", {
        params: {
          authkey: config.msg91.authKey,
          template_id: this.signupTemplateId,
          mobile: userNumber,
          otp_length: 6,
          otp_expiry: otpExp,
        },
        data: { time: otpExp },
      })
      .then((res) => {
        if (res.data.type === "success") {
          return true;
        } else {
          throw new Error(res.data.message);
        }
      })
      .catch((err) => {
        throw new CredentialException(err.message);
      });
    return result;
  }

  public static async verifyOtp(userNumber: string, otp: string) {
    const result = await axios
      .get("https://api.msg91.com/api/v5/otp/verify", {
        params: {
          authkey: config.msg91.authKey,
          mobile: userNumber,
          otp,
        },
      })
      .then((res) => {
        if (res.data.type === "success") {
          return true;
        } else {
          throw new Error(res.data.message);
        }
      })
      .catch((err) => {
        throw new Error(err.message);
      });
    return result;
  }

  public static async resendOtp(userNumber: string) {
    const result = await axios
      .get("https://api.msg91.com/api/v5/otp/retry", {
        params: {
          authkey: config.msg91.authKey,
          mobile: userNumber,
          retrytype: "text", // could be "voice" or "text" (default is "voice")
        },
      })
      .then((res) => {
        if (res.data.type === "success") {
          return true;
        } else {
          throw new Error(res.data.message);
        }
      })
      .catch((err) => {
        throw new Error(err.message);
      });
    return result;
  }
}
