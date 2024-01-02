import moment from "moment";
import { getQueryManager } from "../core/dataLayes/manager";
import { Lead } from "../entity/lead.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { GetSlugEntity } from "../types/GetEntity.type";
import { container } from "../loaders/container";
import { ENTITY } from "../utils/enums/entity.enum";
import _ from "lodash";
import { validationRulesDoctorListing } from "../utils/validationRules";

async function sendNewLeadMessages() {
  try {
    const slugRepo = container.cradle.slugRepo;
    const validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
    const specializationRepo = container.cradle.specializationRepo;
    const serviceRepo = container.cradle.serviceRepository;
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

    let categoryIds: (number | undefined)[] = [];

    for (let i = 0; i < leads.length; i++) {
      const url = leads[i]?.source_url;
      const parseUrl: GetSlugEntity[] = [];
      const segments: string[] = url?.replace(/^\/|\/$/g, "").split("/");

      const newSegments = segments?.filter((segment) => {
        return ![
          "doctors",
          "doctor",
          "clinics",
          "clinic",
          "hospitals",
          "hospital",
          "https:",
          "http",
          "",
          "www.clinicspots.com",
        ].includes(segment);
      });
      if (newSegments && newSegments.length > 0) {
        for (const segment of newSegments) {
          parseUrl.push(await slugRepo.getEntityBySlug(segment));
        }

        // Make params object from the url
        const resultObject = parseUrl?.reduce((result: any, item: any) => {
          if (
            item?.sluggable_type ===
              _.startCase(ENTITY.SPECIALIZATION.toLowerCase()) ||
            item?.sluggable_type === _.startCase(ENTITY.SERVICE.toLowerCase())
          ) {
            result.specialization_or_service = item.slug;
          } else if (
            item?.sluggable_type === _.startCase(ENTITY.CITY.toLowerCase()) ||
            item?.sluggable_type === _.startCase(ENTITY.COUNTRY.toLowerCase())
          ) {
            result.country_or_city = item.slug;
          } else if (
            item?.sluggable_type === _.startCase(ENTITY.AREA.toLowerCase())
          ) {
            result.area = item.slug;
          } else if (
            item?.sluggable_type === _.startCase(ENTITY.DOCTOR.toLowerCase())
          ) {
            result.doctor_slug = item.slug;
          } else if (
            item?.sluggable_type === _.startCase(ENTITY.AREA.toLowerCase())
          ) {
            result.area = item.slug;
          }
          return result;
        }, {});

        console.log(resultObject);

        // const { pageType, specialization, service } =
        //   await validatePageSlugs.execute(
        //     url,
        //     resultObject,
        //     validationRulesDoctorListing()
        //   );

        //   const categories = specialization
        //     ? await specializationRepo.getCategoriesBySpecializationId(
        //         specialization?.sluggable_id
        //       )
        //     : await serviceRepo.getCategoriesByServiceId(service?.sluggable_id);

        //   categoryIds = categories.map((category) => {
        //     return category?.id;
        //   });
      }
    }
  } catch (err: any) {
    handleDbException(err);
  }
}
export default sendNewLeadMessages;
