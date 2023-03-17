import _ from "lodash";
import { City, Page, Question, Slug, Specialization, Tag } from "../entity";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import DbException from "../exceptions/Db.exception";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageOptionsDto } from "../dtos";

class PatientStoryService {
  protected patientStoryRepository = container.cradle.patientStoryRepository;
  protected categoryRepo = container.cradle.categoryRepo;

  async patientStoryListing(
    customPage: Page,
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const patientStoryList =
        await this.patientStoryRepository.getPatientStoryListing(
          pageOptionsDto
        );
      patientStoryList.data.map((patientStory: any) => {
        patientStory.banner = patientStory?.banner
          ? {
              url: getImageUrl(patientStory.banner),
              alt_text: `Patient Story Banner Image`,
            }
          : {
              url: null,
              alt_text: `Patient Story Banner Image`,
            };
      });
      return {
        patientStories: patientStoryList,
        title:
          "Patient Stories: Success stories of patients that inspire others",
        description:
          "Read these powerful and inspirational success stories of patients who have walked through our doors worldwide and pursued medical treatment in India through Clinicspot's assistance.",
        canonical_url: await this.getCanonicalUrl(customPage, xPublicUrl),
        lead_form_source: {
          source: "patientstories",
          service: null,
          specialization: null,
        },
        page_heading:
          "Patient Stories: Success stories of patients that inspire others",
        page_description:
          "Read these powerful and inspirational success stories of patients who have walked through our doors worldwide and pursued medical treatment in India through Clinicspot's assistance.",
        breadcrumbs: {
          Home: "/",
          "Patient Stories": "/patient-stories",
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async getCanonicalUrl(_customPage: Page, x_public_url: string) {
    try {
      const indexOfPageString: any = x_public_url?.indexOf("page=");
      if (indexOfPageString) {
        if (
          x_public_url.slice(indexOfPageString + 5, x_public_url.length) === "1"
        ) {
          const frontendHost = "https://www.clinicspots.com";
          const frontendPath = x_public_url.slice(0, indexOfPageString - 1);
          return `${frontendHost}${frontendPath}`;
        }
      }

      const frontendHost = "https://www.clinicspots.com";
      const frontendPath = x_public_url;
      return `${frontendHost}${frontendPath}`;
    } catch (error) {
      throw error;
    }
  }

  async patientStoryPage(
    customPage: Page,
    xPublicUrl: string,
    patientStorySlug: string
  ) {
    try {
      const patientStory =
        await this.patientStoryRepository.getPatientStoryBySlug(
          patientStorySlug
        );

      patientStory.category_id = _.map(patientStory?.category_obj, "id");
      let story = {
        title: patientStory?.title,
        slug: patientStory?.slug || null,
        url: `/patient-story/${patientStory?.slug}`,
        description: patientStory?.description,
        last_edit: this.getLastEditAttribute(
          patientStory?.updated_at,
          patientStory?.created_at
        ),
        banner: patientStory?.banner_name
          ? {
              url: getImageUrl(patientStory.banner_name) || null,
              alt_text: `Patient Story Banner Image`,
            }
          : {
              url: null,
              alt_text: `Patient Story Banner Image`,
            },
        author: {
          full_name: `${patientStory?.author.first_name} ${patientStory?.author.last_name}`,
          title: patientStory?.author.title,
          type: patientStory?.author_type,
        },
        body: patientStory?.body,
        facility: {
          name: patientStory?.facility?.name,
          type: patientStory?.facility?.type,
          slug: patientStory?.facility?.slug,
          url: `/hospital/${patientStory?.facility?.slug}`,
          about: patientStory?.facility?.about,
          full_address:
            patientStory?.facility?.address_line +
            ", " +
            patientStory?.facility?.additional_address_line +
            ", " +
            patientStory?.facility?.landmark,
          established_in: patientStory?.facility?.established_in,
          city: patientStory?.facility?.city,
          area: patientStory?.facility?.area,
        },
        doctor: {
          full_name: patientStory?.doctor?.first_name
            ? `${patientStory?.doctor?.first_name} ${patientStory?.doctor?.last_name}`
            : null,
          slug: patientStory?.doctor?.slug,
          url: `/doctor/${patientStory?.doctor?.slug}`,
          gender: patientStory?.doctor?.gender,
          experience: `${
            new Date().getFullYear() - patientStory?.doctor?.start_year
          } years of experience`,
          display_picture: patientStory?.doctor?.doctor_image?.name
            ? {
                url: getImageUrl(
                  patientStory.doctor.doctor_image.name,
                  "display_picture"
                ),
                alt_text: `${patientStory?.doctor?.first_name}'s image`,
              }
            : null,
        },
      };

      return {
        patientStory: story,
        title: patientStory?.title,
        description: patientStory?.description,
        keywords: "",
        canonical_url: await this.getCanonicalUrl(customPage, xPublicUrl),
        breadcrumbs: {
          Home: "/",
          [patientStory?.title]: xPublicUrl,
        },
        lead_form_source: await this.getLeadFormSource(
          patientStory?.category_id,
          patientStory?.slug
        ),
        related_questions: await this.getRelatedQuestions(
          patientStory?.category_id,
          patientStory?.tag,
          patientStory?.category_obj
        ),
        related_facility_listing: await this.getRelatedFacilityListing(
          patientStory?.category_id,
          patientStory?.tag,
          patientStory?.category_obj
        ),
        related_doctor_listing: await this.getRelatedDoctorListing(
          patientStory?.category_id,
          patientStory?.tag
        ),
      };
    } catch (error) {
      throw error;
    }
  }

  async getRelatedDoctorListing(
    category_id: number[],
    tag: { tag_id: number; tag: string; type: string; id: number }[]
  ) {
    try {
      let related_doctor_listing: any = {
        label: "Related Doctors",
        links: {},
      };
      let service_id: any = [];
      let doctors: any = [];
      for (let i = 0; i < category_id.length; i++) {
        service_id = [
          ...service_id,
          ...(await this.categoryRepo.getCategoryServiceIds(category_id[i])),
        ];
      }
      //Removing Duplicate service ids
      service_id = [...new Set(service_id)];
      let specialization_id: any = [];
      for (let i = 0; i < category_id.length; i++) {
        specialization_id = [
          ...specialization_id,
          ...(await this.categoryRepo.getCategorySpecializationIds(
            category_id[i]
          )),
        ];
      }
      //Removing Duplicate specialization ids
      specialization_id = [...new Set(specialization_id)];
      let service_length = service_id.length > 5 ? 5 : service_id.length;
      service_id = service_id.slice(0, service_length);

      let specialization_length =
        specialization_id.length > 5
          ? specialization_id.length
          : specialization_id.length;
      specialization_id = specialization_id.slice(0, specialization_length);

      for (let i in tag) {
        if (tag[i].type === "City") {
          let spec = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "city.id as id",
              "city.name as name",
              "slug.slug as city_slug",
              "specialization_slug.slug as specialization_slug",
              "specialization.name as specialization_name",
            ])
            .where(
              "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
            )

            .leftJoin("slug.city", "city", "slug.sluggable_type = 'City'")
            .leftJoin(
              Slug,
              "specialization_slug",
              "specialization_slug.sluggable_id IN (:...specialization_id) and specialization_slug.sluggable_type = 'Specialization'",
              { specialization_id }
            )
            .leftJoin(
              Specialization,
              "specialization",
              "specialization.id = specialization_slug.sluggable_id"
            )

            .where("city.name=:name and city.id=:id", {
              name: tag[i].tag,
              id: tag[i].id,
            })
            .andWhere(
              "specialization.status_id = 1 AND specialization.has_city_page = 1"
            )
            .limit(4)
            .getRawMany();

          doctors = [...doctors, ...spec];
          if (doctors.length > 4) break;
          // }
        } else {
          if (tag[i].type === "Specialization") {
            let spec = await getQueryManager()
              .createQueryBuilder(Slug, "slug")
              .select([
                "specialization_slug.slug as specialization_slug",
                "specialization.name as specialization_name",
              ])

              .leftJoin(
                Slug,
                "specialization_slug",
                "specialization_slug.sluggable_id IN (:...specialization_id) and specialization_slug.sluggable_type = 'Specialization'",
                { specialization_id }
              )
              .leftJoin(
                Specialization,
                "specialization",
                "specialization.id = specialization_slug.sluggable_id"
              )

              .andWhere("specialization.status_id = 1")
              // .groupBy("specialization.name")
              .limit(4)
              .getRawMany();

            doctors = [...doctors, ...spec];
            if (doctors.length > 4) break;
          }
        }
      }
      doctors = [...new Set(doctors)];
      let l = doctors.length > 10 ? 10 : doctors.length;

      for (let i = 0; i < l; i++) {
        let doctor = doctors[i];
        let service_name = doctor.service_name;
        if (doctor.city_slug && doctor.service_name) {
          related_doctor_listing.label = `${doctor.service_name} Doctors in ${doctor.name}`;
          related_doctor_listing.links[
            `${service_name}`
          ] = `/${doctor.service_slug}/${doctor.city_slug}`;
        } else if (doctor.city_slug && doctor.specialization_slug) {
          related_doctor_listing.label = `${doctor.specialization_slug} Doctors in ${doctor.name}`;
          related_doctor_listing.links[
            `${doctor.specialization_name}`
          ] = `/${doctor.specialization_slug}/${doctor.name}`;
        } else {
          related_doctor_listing.links[
            `${
              doctor.service_name || doctor.specialization_name
            } Doctors in India`
          ] = `/${doctor.service_slug || doctor.specialization_slug}/india`;
        }
      }
      return related_doctor_listing;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }

  getLastEditAttribute(updated_at: Date, created_at: Date) {
    try {
      const monthNames = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "June",
        "July",
        "Aug",
        "Sept",
        "Oct",
        "Nov",
        "Dec",
      ];

      if (updated_at?.valueOf() > created_at?.valueOf())
        return `Updated on ${updated_at.getDate()}th, ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else
        return `Created on ${created_at?.getDate()}th, ${
          monthNames[created_at?.getMonth()]
        }'${created_at?.getFullYear() % 100}`;
    } catch (error) {
      throw error;
    }
  }
  async getRelatedQuestions(
    category_id: number[],
    tag: [{ tag_id: number; tag: string; type: string; id: number }],
    category: [{ name: string; slug: string; id: number }]
  ) {
    try {
      let related_questions: any = {
        label: "",
        questions_count: "",
        hub_page_links: {},
        hub_page_link: "",
        questions: [],
      };
      let length = category.length > 4 ? 4 : category.length;

      for (let i = 0; i < length; i++) {
        let category_name = category[i].name;
        related_questions.hub_page_links[
          `${category_name}`
        ] = `/questions/${category[i].slug}`;
      }

      related_questions.hub_page_link = `/questions/${
        category[length - 1].slug
      }`;

      let tag_id: any = [];
      for (let i = 0; i < tag.length; i++) {
        tag_id.push(tag[i].id);
      }
      const questions = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id as id",
          "question.title as title",
          "question.body as question_body",
          "question_slug.slug as question_slug",
          "question.patient_age as patient_age",
          "question.patient_gender as patient_gender",
          "question.author_id",
          "question.author_type",
          "question.created_at",
          "JSON_ARRAYAGG(JSON_OBJECT('body',answer.body,'author_type',answer.author_type,'first_name',doctor.first_name,'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name))as top_answer",
          "qcategory.category_id",
        ])
        .innerJoin(
          "question.answers",
          "answer",
          "answer.author_type = 'Doctor'"
        )
        .orderBy("answer.created_at", "DESC")
        .groupBy("answer.id")
        .groupBy("question.id")
        .innerJoin("answer.doctor", "doctor")
        .leftJoin(
          "doctor.slug",
          "slug",
          "slug.sluggable_id = doctor.id and slug.sluggable_type = 'Doctor'"
        )
        .leftJoin(
          "question.slug",
          "question_slug",
          "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
        )
        .innerJoin(
          "question.questionCategory",
          "qcategory",
          "qcategory.category_id IN (:...category_id)",
          { category_id }
        )
        .innerJoin("qcategory.category", "category")
        .leftJoin(
          Tag,
          "tag",
          "tag.owner_type = 'City' and tag.id in (:...tag)",
          {
            tag: tag_id,
          }
        )
        .orderBy("question.created_at", "DESC")
        .where("question.status_id = 1 and answer.status_id = 1")
        .execute();

      related_questions.questions_count = questions.length;
      related_questions.label = `Question and Answers (${questions.length})`;
      const relatedQuestionsLength =
        related_questions.questions_count > 4
          ? 4
          : related_questions.questions_count;
      for (let i = 0; i < relatedQuestionsLength; i++) {
        related_questions.questions.push({
          body: questions[i]?.question_body,
          slug: questions[i]?.question_slug,
          meta_text: `${questions[i]?.patient_gender} | ${questions[i]?.patient_age}`,
          top_answer: {
            body: questions[i]?.top_answer[0].body,
            author: {
              author_type: questions[i]?.top_answer[0]?.author_type,
              full_name: `${questions[i]?.top_answer[0]?.title_name} ${questions[i]?.top_answer[0]?.first_name} ${questions[i]?.top_answer[0]?.last_name}`,
              display_picture: "",
              slug: questions[i]?.top_answer[0]?.slug,
              url: `/doctor/${questions[i]?.top_answer[0]?.slug}`,
            },
          },
        });
      }

      return related_questions;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }

  async getRelatedFacilityListing(
    category_id: number[],
    tag: [{ tag_id: number; tag: string; type: string; id: number }],
    category_obj: [{ name: string; slug: string; id: number }]
  ) {
    try {
      let related_facility_listing: any = {
        label: "Related Facility Listing",
        links: {},
      };
      let facilities: any = [];
      // if (tag) {
      for (let i in tag) {
        if (tag[i].type === "City") {
          facilities = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "city.name as name",
              "slug.slug as city_slug",
              "category_slug.slug as category_slug",
              "category.name as category_name",
            ])
            .where("city.name=:name and city.id=:id", {
              name: tag[i].tag,
              id: tag[i].id,
            })
            .leftJoin("city.slug", "slug", "slug.sluggable_type = 'City'")
            .leftJoin(
              Slug,
              "category_slug",
              "category_slug.sluggable_id IN (:...category_id) and category_slug.sluggable_type = 'Category'",
              { category_id }
            )
            .leftJoin("slug.category", "category")
            .limit(8)
            .getRawMany();
        }
      }
      //TODO(work on categoryCityFacilityCount)
      if (facilities.length > 2) {
        for (let i = 0; i < facilities.length; i++) {
          related_facility_listing.links[
            `${facilities[i].category_name} Hospitals in ${facilities[i].name}`
          ] = `/hospitals/${facilities[i].category_slug}/${facilities[i].city_slug}`;
        }
      } else {
        for (let i = 0; i < category_obj.length; i++) {
          related_facility_listing.links[
            `${category_obj[i].name} Hospitals in India`
          ] = `/hospitals/${category_obj[i].slug}/india`;
        }
      }

      return related_facility_listing;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
  async getLeadFormSource(category_id: number[], title: string) {
    try {
      let lead_form_source = {
        source: "",
        service: null,
        specialization: {
          id: null,
          name: "",
        },
      };

      lead_form_source.source = title;
      const specializations =
        await this.categoryRepo.getCategorySpecializationIds(category_id[0]);
      if (specializations.length > 0) {
        lead_form_source.specialization.id = specializations[0];
        const spec_name = await getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select(["specialization.name as name"])
          .where("specialization.id=:id", {
            id: specializations[0],
          })
          .getRawOne();

        lead_form_source.specialization.name = `${spec_name.name}`;
      }

      return lead_form_source;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
}

export default PatientStoryService;
