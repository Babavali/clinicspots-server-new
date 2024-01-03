import moment from "moment";
import { getQueryManager } from "../core/dataLayes/manager";
import { Lead } from "../entity/lead.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { GetSlugEntity } from "../types/GetEntity.type";
import { container } from "../loaders/container";
import { ENTITY } from "../utils/enums/entity.enum";
import _ from "lodash";
// import { validationRulesDoctorListing } from "../utils/validationRules";

async function sendNewLeadMessages() {
  try {
    const slugRepo = container.cradle.slugRepo;
    const utilityRepo = container.cradle.utilityRepository;
    // const validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
    // const specializationRepo = container.cradle.specializationRepo;
    // const serviceRepo = container.cradle.serviceRepository;
    let leads = await getQueryManager()
      .createQueryBuilder(Lead, "lead")
      .select([
        "lead.id AS id",
        "lead.category_id AS category_id",
        "lead.source_url AS source_url",
      ])
      .where("lead.created_at > :timestamp", {
        timestamp: moment().subtract(1, "month").toDate(),
      })
      .getRawOne();

    //! Remove this line as it is for testing only
    leads = [leads];
    const doctorIds = await utilityRepo.getCustomDoctorsFromURLs(
      leads[0]?.source_url
    );
    // let categoryIds: (number | undefined)[] = [];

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
        const typeMapping = {
          [_.startCase(ENTITY.SPECIALIZATION.toLowerCase())]: "specialization",
          [_.startCase(ENTITY.SERVICE.toLowerCase())]: "service",
          [_.startCase(ENTITY.COUNTRY.toLowerCase())]: "country",
          [_.startCase(ENTITY.CITY.toLowerCase())]: "city",
          [_.startCase(ENTITY.AREA.toLowerCase())]: "area",
          [_.startCase(ENTITY.DOCTOR.toLowerCase())]: "doctor",
          [_.startCase(ENTITY.FACILITY.toLowerCase())]: "facility",
        };

        const resultObject = parseUrl?.reduce((result: any, item: any) => {
          const type = typeMapping[item?.sluggable_type];
          if (type) {
            result[type] = item.slug;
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
