import { getQueryManager } from "../core/dataLayes/manager";
import { User } from "../entity/user.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import jwt from "jsonwebtoken";
import config from "../config";
import moment from "moment";

class AuthRepository {
    async findByNumber(phoneNumber: string) {
        try {
            const userWithPhone = await getQueryManager()
                .createQueryBuilder(User, "user")
                .select([
                    "user.id AS id",
                    "user.first_name AS first_name",
                    "user.last_name AS last_name",
                    "user.email AS email",
                    "user.country_id AS country_id",
                    "user.phone AS phone_number",
                ])
                .where("phone= :phoneNumber", { phoneNumber })
                .getRawOne();

            if (userWithPhone) {
                const userObj = { id: userWithPhone.id };
                const token = jwt.sign(userObj, config.app.key);
                return { user: userWithPhone, token };
            }
            throw new Error("User does not exists");
        } catch (err: any) {
            handleDbException(err);
        }
    }

    async findByPhoneOrEmail(phoneNumber: string, email: string | undefined) {
        try {
            const userWithPhoneOrEmail = await getQueryManager()
                .createQueryBuilder(User, "user")
                .where("phone = :phoneNumber", { phoneNumber })
                .orWhere("email =:email", { email })
                .getRawOne();

            return userWithPhoneOrEmail;

        } catch (err: any) {
            handleDbException(err);
        }
    }

    async storeAccount(
        firstName: string,
        lastName: string,
        email: string,
        phoneNumber: string,
        country_id: number,
    ) {
        try {
            const user = await getQueryManager()
                .createQueryBuilder()
                .insert()
                .into(User)
                .values({
                    first_name: firstName,
                    last_name: lastName,
                    email,
                    phone: phoneNumber,
                    country_id,
                    created_at: new Date(),
                    updated_at: new Date(),
                })
                .updateEntity(false)
                .execute();

            const userDetails = await getQueryManager()
                .createQueryBuilder(User, "user")
                .select([
                    "user.id AS id",
                    "user.first_name AS first_name",
                    "user.last_name AS last_name",
                    "user.email AS email",
                    "user.country_id AS country_id",
                    "user.phone AS phone_number",
                ])
                .where("id =:id", { id: user.raw.insertId })
                .getRawOne()

            const userObj = { id: user?.raw?.insertId };
            const token = jwt.sign(userObj, config.app.key);
            return { userDetails, token };
        } catch (err: any) {
            handleDbException(err)
        }
    }

    async verifyUser(userId: number) {
        try {
            await getQueryManager()
                .createQueryBuilder()
                .update(User)
                .set({
                    phone_verified_at: moment().format("YYYY-MM-DD HH:mm:ss")
                })
                .where("id = :id", { id: userId })
                .execute()
        } catch (err: any) {
            handleDbException(err);
        }
    }

    async findUserById(userId: number) {
        try {
            return await getQueryManager()
                .createQueryBuilder(User, "user")
                .select("user.phone_verified_at AS phone_verified_at")
                .where("id =:id", { id: userId })
                .getRawOne();
        } catch (err: any) {
            handleDbException(err);
        }
    }

    async googleAuthentication(body: any) {
        try {
            const isAlreadyPresent = await getQueryManager()
                .createQueryBuilder(User, "user")
                .select([
                    "user.id AS id",
                    "user.first_name AS first_name",
                    "user.last_name AS last_name",
                    "user.email AS email"
                ])
                .where("email = :email", { email: body.email })
                .getRawOne();

            let userObj: any;
            let token: any;
            if (!isAlreadyPresent) {
                const user = await getQueryManager()
                    .createQueryBuilder()
                    .insert()
                    .into(User)
                    .values({
                        first_name: body.displayName.split(" ")[0],
                        last_name: body.displayName.split(" ")[1],
                        email: body.email,
                        created_at: new Date(),
                        updated_at: new Date(),
                    })
                    .updateEntity(false)
                    .execute();

                const userDetails = await getQueryManager()
                    .createQueryBuilder(User, "user")
                    .select([
                        "user.id AS id",
                        "user.first_name AS first_name",
                        "user.last_name AS last_name",
                        "user.email AS email"
                    ])
                    .where("id =:id", { id: user.raw.insertId })
                    .getRawOne()

                await this.verifyUser(user.raw.insertId);

                userObj = { id: user?.raw?.insertId };
                token = jwt.sign(userObj, config.app.key);
                return { user: userDetails, token };
            }
            await this.verifyUser(isAlreadyPresent.id);
            userObj = { id: isAlreadyPresent.id };
            token = jwt.sign(userObj, config.app.key);
            return { user: isAlreadyPresent, token };
        } catch (err: any) {
            handleDbException(err);
        }
    }
}

export default AuthRepository;