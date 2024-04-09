import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import _ from "lodash";
import { redisClient } from "../loaders/redis";
import { View } from "../entity";
import { startOfMonth, format } from "date-fns";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { dataSource } from "../core/dataLayes/manager";
// import EmailService from "../services/email.service";

async function storeViewsInDb() {
  try {
    // const slugRepo = container.cradle.slugRepo;
    const redisKeys = await redisClient.keys("PROFILE_VIEWS:ENTITY_ID#*");
    const viewsArr: any[] = [];

    // const emailService = new EmailService();
    // const from = "support@clinicspots.com";
    // const to = "mrigank@clinicspots.com";
    // const subject = "Storing 0 View count in DB";
    // const html = `Views have been inserted in DB at time :- ${new Date()}.The Redis key is:- ${key} and the count is:- ${count}`;

    // await emailService.sendMail(from, to, subject, html);

    for (const key of redisKeys) {
      const match = key.match(
        /ENTITY_ID#(\d+):ENTITY_TYPE#(\w+):VIEW_TYPE#(\w+):X_PUBLIC_URL#(.+)/
      );

      if (match) {
        const count = await redisClient.get(key);

        if (count && parseInt(count, 10) !== 0) {
          const view = {
            count: count ? parseInt(JSON.parse(count), 10) : 0,
            created_at: new Date(),
            updated_at: new Date(),
            entityId: parseInt(match[1], 10),
            entityType: match[2],
            type: match[3],
            url: match[4] || null,
            date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
          };
          viewsArr.push(view);
        }
      }
    }
    if (viewsArr.length > 0) {
      await insertOrUpdateView(viewsArr);
    }
  } catch (err: any) {
    handleDbException(err);
  }
}

async function insertOrUpdateView(viewsArr) {
  const queryBuilder = freegetQueryManager().createQueryBuilder();
  const queryRunner = dataSource.createQueryRunner();
  const insertedViews: any[] = [];
  const updatedViews: any[] = [];
  await queryRunner.startTransaction();
  try {
    await Promise.all(
      viewsArr.map(async (view) => {
        const value = {
          viewable_id: view.entityId,
          viewable_type: _.startCase(view.entityType.toLowerCase()),
          count: view.count,
          type: view.type,
          url: view.url,
          date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
          created_at: new Date(),
          updated_at: new Date(),
        };
        const existingView = await freegetQueryManager()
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
        if (existingView) {
          updatedViews.push(value);
        } else {
          insertedViews.push(value);
        }
      })
    );
    if (insertedViews.length > 0) {
      await queryBuilder.insert().into(View).values(insertedViews).execute();
    }
    if (updatedViews.length > 0) {
      await Promise.all(
        updatedViews.map(async (view) => {
          await queryBuilder
            .update(View)
            .set({
              count: view.count,
              updated_at: new Date(),
            })
            .where("viewable_id = :entityId", { entityId: view.viewable_id })
            .andWhere("viewable_type = :entityType", {
              entityType: view.viewable_type,
            })
            .andWhere("type = :type", { type: view.type })
            .andWhere("url = :url", { url: view.url })
            .andWhere("date = :date", {
              date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
            })
            .execute();
        })
      );
    }
    await queryRunner.commitTransaction();
  } catch (err: any) {
    await queryRunner.rollbackTransaction();
    handleDbException(err);
  }
}

export default storeViewsInDb;
