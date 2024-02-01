import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import _ from "lodash";
import { redisClient } from "../loaders/redis";
import { View } from "../entity";
import { startOfMonth, format } from "date-fns";
import { getQueryManager } from "../core/dataLayes/manager";
// import EmailService from "../services/email.service";

async function storeViewsInDb() {
  try {
    // const slugRepo = container.cradle.slugRepo;
    const redisKeys = await redisClient.keys("PROFILE_VIEWS:ENTITY_ID#*");
    for (const key of redisKeys) {
      const match = key.match(
        /ENTITY_ID#(\d+):ENTITY_TYPE#(\w+):VIEW_TYPE#(\w+):X_PUBLIC_URL#(.+)/
      );

      if (match) {
        const count = await redisClient.get(key);
        await insertOrUpdateView({
          count: count ? parseInt(count, 10) : 0,
          created_at: new Date(),
          updated_at: new Date(),
          entityId: parseInt(match[1], 10),
          entityType: match[2],
          type: match[3],
          url: match[4],
          date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
        });
      }
    }
    // const emailService = new EmailService();
    // const from = "support@clinicspots.com";
    // const to = "mrigank@clinicspots.com";
    // const subject = "Views Updated In DB";
    // const html = `Views have been inserted in DB at time :- ${new Date()}`;

    // await emailService.sendMail(from, to, subject, html);
  } catch (err: any) {
    handleDbException(err);
  }
}

async function insertOrUpdateView(view) {
  const existingView = await getQueryManager()
    .createQueryBuilder(View, "view")
    .where("view.viewable_id = :entityId", { entityId: view.entityId })
    .andWhere("view.viewable_type = :entityType", {
      entityType: view.entityType,
    })
    .andWhere("view.type = :type", { type: view.type })
    .andWhere("view.url = :url", { url: view.url })
    .andWhere("view.date = :date", {
      date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
    })
    .getRawOne();
  if (!existingView) {
    await getQueryManager()
      .createQueryBuilder()
      .insert()
      .into(View)
      .values({
        viewable_id: view.entityId,
        viewable_type: _.startCase(view.entityType.toLowerCase()),
        count: view.count,
        type: view.type,
        url: view.url,
        date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
        created_at: new Date(),
        updated_at: new Date(),
      })
      .updateEntity(false)
      .execute();
  } else {
    await getQueryManager()
      .createQueryBuilder()
      .update(View)
      .set({
        count: view.count,
      })
      .where("viewable_id = :entityId", { entityId: view.entityId })
      .andWhere("viewable_type = :entityType", { entityType: view.entityType })
      .andWhere("type = :type", { type: view.type })
      .andWhere("url = :url", { url: view.url })
      .andWhere("date = :date", {
        date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
      })
      .execute();
  }
}

export default storeViewsInDb;
