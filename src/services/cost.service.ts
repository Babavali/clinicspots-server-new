import { container } from "../loaders/container";
import { Page } from "../entity";
import cls from "../plugins/cls";

class CostService {
  protected page: Page;

  protected costRepository = container.cradle.costRepository;
  // protected slugRepo = container.cradle.slugRepo;
  // protected categoryRepo = container.cradle.categoryRepo;

  async costPage(costSlug: string) {
    try {
      this.page = await cls.get("page");

      // console.log("22");
      const cost = await this.costRepository.getCostPage(costSlug);
      console.log(cost.page);

      let result = {
        title: cost?.page?.title,
        description: cost?.page?.description,
        url: cost?.page?.url,
        page_heading: cost?.page?.meta_data?.page_heading,
        page_cost: {
          min: `$${cost.min}`,
          max: `$${cost.max}`,
          avg: `$${cost.min}`,
        },
      };
      return result;
    } catch (error) {
      throw error;
    }
  }
}
export default CostService;
