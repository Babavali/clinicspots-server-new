import { container } from "../loaders/container";

export default class AuthService {
    protected authRepository = container.cradle.authRepository;
    protected messageService = container.cradle.messageService;

    async sendOtp(body: {
        type: string;
        phone_number: string;
        email?: string;
    }) {
        try {
            if (body.type === "login") {
                const accountExists = await this.authRepository.findByNumber(
                    body.phone_number
                );
                if (accountExists) {
                    return this.messageService.sendOtp(body.phone_number);
                } else {
                    throw new Error("No Accounts linked with this phone number found");
                }
            }

            if (body.type === "signup") {
                const accountExists = await this.authRepository.findByPhoneOrEmail(
                    body.phone_number,
                    body.email
                );
                if (accountExists) {
                    throw new Error("User already exists");
                }
                return this.messageService.sendOtp(body.phone_number);
            }
        } catch (err) {
            throw err;
        }
    }

    async signup(body: {
        first_name: string;
        last_name: string;
        email: string;
        phone_number: string;
        country_id: number;
    }) {
        try {
            const user = await this.authRepository.storeAccount(
                body.first_name,
                body.last_name,
                body.email,
                body.phone_number,
                body.country_id
            );
            if (user) {
                return { user: user.userDetails, token: user?.token };
            }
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
                const user = await this.authRepository.findByNumber(phoneNumber);
                await this.authRepository.verifyUser(user?.user.id)
                return user;
            }
        } catch (err) {
            throw err;
        }
    }

    async googleAuthentication(body: any) {
        try {
            return await this.authRepository.googleAuthentication(body);
        } catch (err) {
            throw err;
        }
    }
}
