import { container } from "../loaders/container";

export default class AuthService {
    protected messageService = container.cradle.messageService;

    async sendOtp(body: {
        type: string;
        phone_number: string;
        email?: string;
    }) {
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
            if (body.displayName.split(" ")[0] && body.displayName.split(" ")[1] && body.email) {
                return true;
            }
        } catch (err) {
            throw err;
        }
    }
}
