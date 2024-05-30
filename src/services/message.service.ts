import axios from "axios";
import config from "../config";
import CredentialException from "../exceptions/credential.exception";
import BadRequestException from "../exceptions/badRequest.exception";
export default class MessageService {
    private signupTemplateId = "62751321237ad945ae2bd88b";

    async sendOtp(userNumber: string) {
        const otpExp = 10; // time in minutes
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
                    throw new BadRequestException({
                        message: res.data.message
                    });
                }
            })
            .catch((err) => {
                throw new CredentialException(err.message);
            });
        return result;
    }

    async verifyOtp(userNumber: string, otp: string) {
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
                    throw new BadRequestException({
                        message: res.data.message
                    });
                }
            })
            .catch((err) => {
                throw new BadRequestException({
                    message: err.message
                });
            });
        return result;
    }

    async resendOtp(userNumber: string) {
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
                    throw new BadRequestException({
                        message: res.data.message
                    });
                }
            })
            .catch((err) => {
                throw new BadRequestException({
                    message: err.message
                });
            });
        return result;
    }
}
