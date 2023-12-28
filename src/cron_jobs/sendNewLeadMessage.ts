import moment from "moment";
import { getQueryManager } from "../core/dataLayes/manager";
import { Lead } from "../entity/lead.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
// import { container } from "../loaders/container";

async function sendNewLeadMessages() {
  try {
    //   const addLeadService = container.cradle.leadService;
    const leads = await getQueryManager()
      .createQueryBuilder(Lead, "lead")
      .select([
        "lead.id AS id",
        "lead.category_id AS category_id",
        "lead.source_url AS source_url",
      ])
      .where("lead.created_at > :timestamp", {
        timestamp: moment().subtract(1, "month").toDate(),
      })
      .getRawMany();

    console.log({ [`credr`]: leads });
  } catch (err: any) {
    handleDbException(err);
  }
}
export default sendNewLeadMessages;
