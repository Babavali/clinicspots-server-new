import { getQueryManager } from "../core/dataLayes/manager";
import { LeadTemplate } from "../entity/leadTemplate.entity";

class LeadRepository {
  async getLeadTemplates(templateIds: number[]) {
    const Result = await getQueryManager()
      .createQueryBuilder(LeadTemplate, "lead_template")
      .select([
        "lead_template.template_data AS template_data",
        "lead_template.id AS id",
      ])
      .where("lead_template.id IN (:...templateIds)", {
        templateIds,
      })
      .getRawMany();
    return Result;
  }
}

export default LeadRepository;
