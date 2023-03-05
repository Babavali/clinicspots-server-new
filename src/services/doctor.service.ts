import _, { lowerCase } from "lodash";
import { container } from "../loaders/container";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Answer,
  Area,
  City,
  Country,
  Doctor,
  DoctorVisit,
  Facility,
  Faq,
  Page,
  Question,
  QuestionCategory,
  Service,
  ServiceProvider,
  Slug,
  Specialization,
  SpecializationOwner,
  State,
  Tag,
  Taggable,
} from "../entity";
import { getImageUrl } from "./image.service";
import config from "../config";
import { PageOptionsDto } from "../dtos";
class DoctorService {
  protected doctorRepo = container.cradle.doctorRepo;
  protected facilityRepo = container.cradle.facilityRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected serviceRepo = container.cradle.serviceRepo;
  protected areaRepo = container.cradle.areaRepo;
  protected specializationRepo = container.cradle.specializationRepo;
  protected leadRepository = container.cradle.leadRepository;
  protected specialization: Specialization | null;
  protected service: Service | null;
  protected customPage: Page | null;
  protected entities: any = {};
  protected doctors: any;
  protected citySlug: string | null;
  protected countrySlug: string | null;
  protected metaData: {
    service: string | undefined;
    specialization: string | undefined;
    category: string;
    city: string | undefined;
    country: string | undefined;
    area: string | undefined;
    type_text: string;
    geo_text: string | undefined;
  } = {
    service: "",
    specialization: "",
    category: "",
    city: "",
    country: "",
    area: "",
    type_text: "",
    geo_text: "",
  };

  async getDoctorListing(
    {
      specializationOrService,
      countryOrCity,
      area,
      pageType,
    }: {
      specializationOrService: Slug;
      countryOrCity: number;
      area: Slug;
      pageType: string;
    },
    { customPage, xPublicUrl }: { customPage: Page; xPublicUrl: string },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      this.customPage = customPage;

      if (
        [
          "specialization_country",
          "specialization_city",
          "specialization_area",
        ].includes(pageType)
      ) {
        this.specialization =
          await this.specializationRepo.getSpecializationById(
            specializationOrService.sluggable_id
          );
      } else if (
        ["service_country", "service_city", "service_area"].includes(pageType)
      ) {
        this.service = await this.serviceRepo.getServiceById(
          specializationOrService.sluggable_id
        );
      }

      this.metaData = await this.setMetaData(
        specializationOrService,
        countryOrCity,
        area,
        pageType
      );

      this.doctors = await this.doctorRepo.getDoctorListing(
        customPage,
        { specializationOrService, countryOrCity, area, pageType },
        pageOptionsDto
      );

      const result: any = await Promise.all(
        this.doctors.data.map(async (doctor) => {
          doctor.memberships = [...new Set(doctor.memberships)];
          doctor.educations = [...new Set(doctor.educations)];
          doctor.experience = _.uniqBy(
            doctor?.experience,
            function (obj: {
              role: string;
              organization: string;
              started_at: string;
              ended_at: string;
            }) {
              return obj.organization;
            }
          ).map((experience) => {
            return {
              role: experience.role,
              organization: experience.organization,
              started_at: experience.started_at,
              ended_at: experience.ended_at,
            };
          });

          doctor.awards = _.uniqBy(
            doctor?.awards,
            function (obj: { name: string; year: string }) {
              return obj.name;
            }
          ).map((award) => {
            return {
              name: award.name,
              year: award.year,
            };
          });

          doctor.facilities = _.uniqBy(
            doctor?.facilities,
            function (obj: {
              name: string;
              type: string;
              slug: string;
              area_id: number;
              city_id: number;
              latitude: number;
              longitude: number;
              fee: number;
              on_call: boolean;
              city_name: string;
              visiting_hours: string;
            }) {
              return obj.slug;
            }
          ).map((facility) => {
            return {
              name: facility.name,
              type: facility.type,
              slug: facility.slug,
              area_id: facility.area_id,
              city_name: facility.city_name,
              city_id: facility.city_id,
              latitude: facility.latitude,
              longitude: facility.longitude,
              fee: facility.fee,
              on_call: facility.on_call,
              visiting_hours: facility.visiting_hours,
            };
          });

          return {
            id: doctor.id,
            full_name: doctor?.middle_name
              ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name}`
              : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name}`,
            slug: doctor?.doctorSlug,
            city_id: doctor?.city_id,
            url: `/doctor/${doctor?.doctorSlug}`,
            // TODO (pass the whole doctor obj so no need to fetch doctor data again)
            bio: await this.getDoctorBio(doctor.id),
            text_info: doctor?.custom_page_meta?.text_info,
            // TODO (pass the whole doctor obj so no need to fetch doctor data again)
            auto_text_info: await this.getDoctorTextInfo(doctor.id),
            gender: doctor?.gender,
            promotion: doctor?.promotion ? true : false,
            website: doctor?.website,
            display_picture: doctor?.media
              ? {
                  url: getImageUrl(doctor.media, "facility_profile_desktop"),
                  alt_text: `${doctor.first_name}'s logo`,
                }
              : {},

            calling_number: doctor?.phone || null,
            memberships: doctor?.memberships[0] ? doctor?.memberships : [],
            emails: doctor?.email || null,
            educations: doctor?.educations[0]?.course ? doctor?.educations : [],
            experience: this.getDoctorExperience(doctor?.start_year),
            specializations: await this.fetchDoctorSpecializations(doctor.id),
            services: await this.fetchDoctorServices(doctor.id),
            facilities: await this.getFacilitiesVisited(doctor?.facilities),
          };
        })
      );

      const listing = {
        doctors: {
          data: result,
          meta: this.doctors.meta,
        },
        listing_type: pageType,
        title: this.getListingPageTitle(),
        page_heading: this.getPageHeading(pageType),
        description: this.getListingPageDescription(pageType),
        robots: this.robots(),
        canonical_url: await this.canonical_url(xPublicUrl),
        lead_form_source: await this.getListingLeadFormSource(
          specializationOrService,
          countryOrCity,
          area,
          pageType
        ),
        doctor_label: {},
        get_contact_number: {},
        top_content: this.customPage?.meta_data?.top_content || null,
        bottom_content: this.customPage?.meta_data?.bottom_content || null,
        lead_templates: await this.getListingLeadTemplates(),
        content_sections: {
          heading: `More about ${
            this.service?.name || this.specialization?.adjective
          }`,
          sections: [],
        },
        breadcrumbs: await this.getBreadcrumbsOfListing(
          pageType,
          specializationOrService,
          countryOrCity,
          area
        ),
        nearby_links: area
          ? await this.getNearbyListing(specializationOrService, area)
          : {
              label: "Nearby Localities",
              links: {},
            },
        // TODO
        related_cost_pages: {
          label: "Cost of Treatment",
          links: {},
        },
        location_based_links: await this.getListingLocationBasedLinks(
          pageType,
          specializationOrService,
          countryOrCity
        ),
        custom_links: await this.getCustomListingLinks(pageType),
        faqs: await this.getListingFaqs(specializationOrService),
        related_questions: await this.getRelatedQuestions(
          specializationOrService
        ),
      };

      // Clear all instance data
      //TODO (💩have to clean this code)
      this.specialization = null;
      this.service = null;
      this.customPage = null;
      this.entities = {};
      this.doctors = null;
      this.citySlug = null;
      this.countrySlug = null;
      this.metaData = {
        service: "",
        specialization: "",
        category: "",
        city: "",
        country: "",
        area: "",
        type_text: "",
        geo_text: "",
      };
      return listing;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorTextInfo(doctorId: number) {
    try {
      let highlights: string[] = [];
      let requiredNumOHighlights: number = 3;
      const doctor = await getQueryManager()
        .createQueryBuilder(Doctor, "doctor")
        .select([
          "JSON_ARRAYAGG(JSON_OBJECT('name',doctorMembership.name ))as memberships",
          "(JSON_ARRAYAGG(JSON_OBJECT('name', docAward.name, 'year', docAward.year)))as awards",
          "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
        ])
        .leftJoin("doctor.doctor_award", "docAward")
        .leftJoin("doctor.doctor_membership", "doctorMembership")
        .leftJoin("doctor.doctor_experience", "doctorExperience")
        .where("doctor.id = :doctorId", { doctorId })
        .getRawOne();
      doctor.memberships = [...new Set(doctor.memberships)];

      doctor.memberships = _.uniqBy(
        doctor?.memberships,
        function (obj: { name: string }) {
          return obj.name;
        }
      ).map((membership) => {
        return {
          name: membership.name,
        };
      });

      doctor.experience = _.uniqBy(
        doctor?.experience,
        function (obj: {
          role: string;
          organization: string;
          started_at: string;
          ended_at: string;
        }) {
          return obj.organization;
        }
      ).map((experience) => {
        return {
          role: experience.role,
          organization: experience.organization,
          started_at: experience.started_at,
          ended_at: experience.ended_at,
        };
      });

      doctor.awards = _.uniqBy(
        doctor?.awards,
        function (obj: { name: string; year: string }) {
          return obj.name;
        }
      ).map((award) => {
        return {
          name: award.name,
          year: award.year,
        };
      });

      for (let index = 0; index < doctor?.awards.length; index++) {
        const award = doctor?.awards[index];
        if (highlights.length < requiredNumOHighlights && award.name) {
          let awardText: string = award?.name + ".";
          if (award.year) {
            const year = await this.convertYearToNumber(award.year);
            awardText = award.name + " in " + year + ".";
          }
          highlights.push(awardText);

          doctor?.experience?.forEach((experience) => {
            if (
              highlights.length < requiredNumOHighlights &&
              experience?.role &&
              experience?.organization
            ) {
              const experienceText: string =
                experience.role + " at " + experience.organization + ".";
              highlights.push(experienceText);

              doctor?.memberships?.forEach((membership) => {
                if (
                  highlights.length < requiredNumOHighlights &&
                  membership?.name
                ) {
                  const membershipText: string =
                    "Member of " + membership.name + ".";
                  highlights.push(membershipText);
                }
              });
            }
          });
        }
      }

      return highlights.length > 0 ? highlights : null;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedQuestions(specializationOrService: Slug) {
    try {
      let category: {
        category_name: string;
        slug: string;
        category_id: number;
      } = {
        category_name: "",
        slug: "",
        category_id: 0,
      };

      if (specializationOrService.sluggable_type === "Specialization") {
        category = await this.specializationRepo.getSpecializationCategory(
          specializationOrService.sluggable_id
        );
      } else if (specializationOrService.sluggable_type === "Service") {
        category = await this.serviceRepo.getServiceCategory(
          specializationOrService.sluggable_id
        );
      }

      if (category) {
        const categorySlug = category?.slug;
        // if(category && categorySlug)
        let questionQuery = getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS body",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "slug.slug AS slug",
            "doctor.first_name AS first_name",
            "doctor.last_name AS last_name",
            "docSlug.slug AS docSlug",
            "doctor.title_name AS title_name",
            "answer.body AS answer_body",
            "answer.author_type AS answer_author_type",
            "answer.author_id AS answer_author_id",
            "docSlug.slug AS docSlug",
            "media.name as media_name",
          ])
          .addSelect(
            "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1)",
            "answers_count"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
          )
          .innerJoin(
            Answer,
            "answer",
            "question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1"
          )
          .leftJoin(Doctor, "doctor", "doctor.id = answer.author_id")
          .leftJoin(
            Slug,
            "docSlug",
            "docSlug.sluggable_id = doctor.id AND docSlug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .where("question.status_id = 1 AND answer.status_id = 1")
          .groupBy("question.id")
          .orderBy("question.created_at", "DESC");
        // .limit(5);
        if (category && categorySlug) {
          questionQuery = questionQuery.innerJoin(
            QuestionCategory,
            "qc",
            "qc.category_id = :categoryId AND qc.question_id = question.id",
            { categoryId: category.category_id }
          );
        }
        let questions = await questionQuery.getRawMany();
        const length = questions.length;
        questions = questions.slice(0, 5);

        let q1: any = [];
        questions.forEach((question) => {
          let q: any = {};
          q.body = question.body;
          q.answers_count = question.answers_count;
          q.slug = question.slug;
          q.meta_text =
            question?.patient_age && question.patient_gender
              ? `${question?.patient_gender} | ${question?.patient_age}`
              : null;
          q.top_answer = {
            body: question.answer_body,
            author: {
              author_type: question.answer_author_type,
              full_name: `${question?.title_name} ${question?.first_name} ${question?.last_name}`,
              display_picture: {
                url: getImageUrl(question?.media_name, "display_picture"),
                alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
              },
              slug: question.docSlug,
              url: `/doctor/${question.docSlug}`,
            },
          };
          q1.push(q);
        });
        const result = {
          label: `Questions & Answers on ${
            '"' +
            (this.specialization?.adjective
              ? this.specialization?.adjective
              : this.service?.name) +
            '"'
          } (${length})`,
          questions_count: length,
          hub_page_link: {
            [category.category_name]: `/questions/${categorySlug || ""}`,
          },
          questions: q1,
        };

        return result;
      } else {
        return {
          label: `Questions & Answers on ${
            '"' +
            (this.specialization?.adjective
              ? this.specialization?.adjective
              : this.service?.name) +
            '"'
          } `,
          questions_count: 0,
          hub_page_link: "/questions/",
          questions: [],
        };
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getListingFaqs(specializationOrService: Slug) {
    try {
      const Label = "Frequently Asked Questions";
      if (specializationOrService.sluggable_type === "Specialization") {
        const faqs = await getQueryManager()
          .createQueryBuilder(Tag, "tag")
          .select(["faq.question as question", "faq.answer as answer"])
          .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
          .innerJoin(
            Faq,
            "faq",
            "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
          )
          .where(
            "tag.owner_id = :specId AND tag.owner_type = 'Specialization'",
            {
              specId: specializationOrService.sluggable_id,
            }
          )
          .andWhere("faq.status_id = 1")
          .limit(8)
          .getRawMany();
        return { label: Label, data: faqs };
      } else {
        const faqs = await getQueryManager()
          .createQueryBuilder(Tag, "tag")
          .select(["faq.question as question", "faq.answer as answer"])
          .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
          .innerJoin(
            Faq,
            "faq",
            "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
          )
          .where("tag.owner_id = :serviceId AND tag.owner_type = 'Service'", {
            serviceId: specializationOrService.sluggable_id,
          })
          .andWhere("faq.status_id = 1")
          .limit(8)
          .getRawMany();
        return { label: Label, data: faqs };
        //City code not needed as all the faqs will have one tag.
        // $faqs = $faqs
        // ->whereDoesnthave('tags', function ($query) use ($slugs) {
        // 	if (isset($slugs[1])) {
        // 		$query->where('tags.owner_type', 'City')->where('tags.owner_id', '<>', $slugs[1]->sluggable_id);
        // 	}
        // })
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getNearbyListing(specializationOrService: Slug, area: Slug) {
    try {
      let nearByAreaIds = await this.areaRepo.nearByAreaIds(area?.sluggable_id);
      let result = {
        label: "Nearby Localities",
        links: {},
      };

      nearByAreaIds.forEach(async (nearByAreaId) => {
        const areaName = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .select([
            "area.name as name",
            "slug.slug as slug",
            "citySlug.slug as city_slug",
          ])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = area.id AND slug.sluggable_type = 'Area'"
          )
          .innerJoin(
            Slug,
            "citySlug",
            "citySlug.sluggable_id = area.city_id AND citySlug.sluggable_type = 'City'"
          )
          .where("area.id = :areaId", { areaId: nearByAreaId })
          .getRawOne();
        result.links[
          areaName.name
        ] = `/${specializationOrService.slug}/${areaName.city_slug}/${areaName.slug}`;
      });
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getCustomListingLinks(_pageType: string) {
    try {
      let arr: { label: string; links: { [key: string]: string } } = {
        label: this.customPage?.meta_data["side_links"]["label"] || "Relevant",
        links: {},
      };
      let link: string;
      let label: any;
      if (this.customPage?.meta_data["side_links"]) {
        for ([link, label] of Object.entries(
          this.customPage.meta_data["side_links"]["links"]
        )) {
          arr.links[label] = link;
        }
      }
      return arr;
    } catch (error: any) {
      throw error;
    }
  }

  async getListingLocationBasedLinks(
    pageType: string,
    specializationOrService: Slug,
    countryOrCity: number
  ) {
    try {
      const country = await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select(["slug.slug AS slug", "country.name AS name"])
        .innerJoin(State, "state", "state.country_id = country.id")
        .innerJoin(City, "city", "city.state_id = state.id")
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
        )

        .where("city.id = :id", { id: countryOrCity })
        .getRawOne();

      if (country.name === "India") {
        if (pageType.indexOf("specialization") > -1) {
          return {
            label: "Other searched Cities",
            links: {
              [`${this.specialization?.adjective}s in Mumbai`]: `/${specializationOrService.slug}/mumbai`,
              [`${this.specialization?.adjective}s in Delhi`]: `/${specializationOrService.slug}/delhi`,
              [`${this.specialization?.adjective}s in Bangalore`]: `/${specializationOrService.slug}/bangalore`,
              [`${this.specialization?.adjective}s in Chennai`]: `/${specializationOrService.slug}/chennai`,
              [`${this.specialization?.adjective}s in Hyderabad`]: `/${specializationOrService.slug}/hyderabad`,
              [`${this.specialization?.adjective}s in Pune`]: `/${specializationOrService.slug}/pune`,
              [`${this.specialization?.adjective}s in Ahmedabad`]: `/${specializationOrService.slug}/ahmedabad`,
              [`${this.specialization?.adjective}s in Kolkata`]: `/${specializationOrService.slug}/kolkata`,
            },
          };
        }
      } else if (country.name === "Turkey") {
        return {
          label: "Other searched Cities",
          links: {
            [`${this.specialization?.adjective}s in Istanbul`]: `/${specializationOrService.slug}/istanbul`,
            [`${this.specialization?.adjective}s in Ankara`]: `/${specializationOrService.slug}/ankara`,
            [`${this.specialization?.adjective}s in Antalya`]: `/${specializationOrService.slug}/antalya`,
            [`${this.specialization?.adjective}s in Bursa`]: `/${specializationOrService.slug}/bursa`,
            [`${this.specialization?.adjective}s in Izmir`]: `/${specializationOrService.slug}/izmir`,
          },
        };
      } else {
        return {
          label: "Other searched Cities",
          links: [],
        };
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getBreadcrumbsOfListing(
    pageType: string,
    specializationOrService: Slug,
    countryOrCity: number,
    area: Slug
  ) {
    try {
      let breadcrumbs = {};
      const slug = specializationOrService?.slug;

      if (["specialization_country", "service_country"].includes(pageType)) {
        breadcrumbs = {
          Home: "/",
          [this.metaData.type_text]: `/${slug}/${this.metaData.geo_text}`,
        };
      } else {
        const country = await getQueryManager()
          .createQueryBuilder(Country, "country")
          .select(["slug.slug AS slug", "citySlug.slug AS citySlug"])
          .innerJoin(State, "state", "state.country_id = country.id")
          .innerJoin(City, "city", "city.state_id = state.id")
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
          )
          .innerJoin(
            Slug,
            "citySlug",
            "citySlug.sluggable_id = city.id AND citySlug.sluggable_type = 'City'"
          )
          .where("city.id = :id", { id: countryOrCity })
          .getRawOne();
        breadcrumbs = {
          Home: "/",
          [this.metaData.type_text]: `/${slug}/${country.slug}`,
        };
        if (pageType === "specialization_city" || pageType === "service_city") {
          breadcrumbs[`${this.metaData.city}`] = `/${slug}/${country.citySlug}`;
        }
        if (pageType === "specialization_area" || pageType === "service_area") {
          breadcrumbs[`${this.metaData.city}`] = `/${slug}/${country.citySlug}`;
          breadcrumbs[
            `${this.metaData.area}`
          ] = `/${slug}/${country.citySlug}/${area.slug}`;
        }
      }
      return breadcrumbs;
    } catch (error: any) {
      throw error;
    }
  }

  async getListingLeadTemplates() {
    try {
      let idsArr = this.customPage?.meta_data?.lead_forms || [];
      let result =
        idsArr && Object.values(idsArr).length > 0
          ? await this.leadRepository.getLeadTemplates(idsArr)
          : [];
      return { order: idsArr, data: result };
    } catch (error: any) {
      throw error;
    }
  }

  getPageHeading(pageType: string) {
    try {
      if (this.customPage?.meta_data?.page_heading) {
        return this.customPage?.meta_data?.page_heading;
      } else {
        let typeText = this.metaData.type_text;
        let geoText = this.metaData.geo_text;
        if (this.metaData?.area != null) {
          geoText = `${this.metaData.area} & nearby areas in ${this.metaData.city}`;
        }
        if (
          [
            "specialization_country",
            "category_country",
            "service_country",
          ].includes(pageType)
        ) {
          geoText = this.metaData.country;
        }
        return `${typeText} in ${geoText}`;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getListingLeadFormSource(
    specializationOrService: Slug,
    countryOrCity: number,
    area: Slug,
    pageType: string
  ) {
    try {
      let slug = specializationOrService.slug;
      if (pageType.indexOf("country") >= 0) {
        const countrySlug = await this.slugRepo.getSlugOfCountry(countryOrCity);
        slug += "-" + countrySlug?.slug;
      }
      if (pageType.indexOf("city") >= 0) {
        const citySlug = await this.slugRepo.getSlugOfCity(countryOrCity);

        slug += "-" + citySlug?.slug;
      }
      if (pageType.indexOf("area") >= 0) {
        const citySlug = await this.slugRepo.getSlugOfCity(countryOrCity);

        slug += "-" + area.slug;
        slug += "-" + citySlug?.slug;
      }

      // const { service, specialization } = this.metaData;

      if (specializationOrService.sluggable_type === "Specialization") {
        return {
          source: slug,
          specialization: {
            id: specializationOrService.sluggable_id,
            name: this.specialization?.adjective,
          },
        };
      }
      if (specializationOrService.sluggable_type === "Service") {
        return {
          source: slug,
          service: {
            id: specializationOrService.sluggable_id,
            name: this.service?.name,
          },
        };
      }
    } catch (error: any) {
      throw error;
    }
  }

  robots() {
    if (process.env.NODE_ENV !== "production") {
      return "nofollow, noindex";
    }
    if (this.customPage?.meta_data?.robots) {
      return this.customPage.meta_data.robots;
    }

    if (this.doctors?.data?.length >= 4) {
      return "follow, index";
    }
  }

  getListingPageDescription(pageType: string) {
    try {
      if (this?.customPage?.description) {
        return this.customPage.description;
      }
      const { type_text, geo_text } = this.metaData;
      if (["specialization_area", "service_area"].includes(pageType)) {
        return `Find the best ${type_text} in ${geo_text} & make an appointment online instantly! View consultation cost & address of specialist in ${geo_text} & Nearby.`;
      }
      return `Find the best ${type_text} in ${geo_text} & make an appointment online instantly! View consultation cost & address of specialist in ${geo_text}.`;
    } catch (error: any) {
      throw error;
    }
  }

  getListingPageTitle() {
    if (this.customPage && this.customPage.title) {
      return this.customPage.title;
    }
    return `10 Best ${this.metaData.type_text} in ${
      this.metaData.geo_text ? this.metaData.geo_text : "& Nearby"
    } - Updated ${new Date().getFullYear()} | ClinicSpots`;
  }

  async setMetaData(
    specializationOrService: Slug,
    countryOrCityId: number,
    area: Slug,
    pageType: string
  ) {
    try {
      if (specializationOrService) {
        if (specializationOrService.sluggable_type === "Specialization") {
          this.metaData.specialization = this.specialization?.adjective;
          this.metaData.type_text = `${this.specialization?.adjective}s`;
        }
        if (specializationOrService.sluggable_type === "Service") {
          this.metaData.service = this.service?.name;
          this.metaData.type_text = `${this.service?.name} doctors`;
        }
      }
      if (area) {
        const city = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["name"])
          .where("city.id = :id", { id: countryOrCityId })
          .getRawOne();

        this.metaData.geo_text = `${
          (await this.areaRepo.getAreaById(area.sluggable_id))?.name
        }, ${city?.name}`;
        this.metaData.city = city?.name;
        this.metaData.area = (
          await this.areaRepo.getAreaById(area.sluggable_id)
        )?.name;
      }
      if (
        countryOrCityId &&
        ["specialization_country", "service_country"].includes(pageType)
      ) {
        const country = await getQueryManager()
          .createQueryBuilder(Country, "country")
          .select(["name"])
          .where("country.id = :id", { id: countryOrCityId })
          .getRawOne();

        this.metaData.geo_text = country?.name;
        this.metaData.country = country?.name;
      }
      if (
        countryOrCityId &&
        ["specialization_city", "service_city"].includes(pageType)
      ) {
        const city = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["name"])
          .where("city.id = :id", { id: countryOrCityId })
          .getRawOne();

        this.metaData.geo_text = city?.name;
        this.metaData.city = city?.name;
      }
      return this.metaData;
    } catch (error: any) {
      throw error;
    }
  }

  async fetchDoctorServices(doctorId: number) {
    try {
      const services = await this.getDoctorServices(doctorId);
      let result: string[] = [];
      services.forEach((service) => {
        result.push(service.name);
      });
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async fetchDoctorSpecializations(doctorId: number) {
    try {
      const specializations = await this.getDoctorSpecializations(doctorId);
      let result: string[] = [];
      specializations.forEach((specialization) => {
        result.push(specialization.adjective);
      });
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorBio(doctorId: number) {
    try {
      const doctorObj = await getQueryManager()
        .createQueryBuilder(Doctor, "doctor")
        .select([
          "doctor.id AS id",
          "doctor.title_name AS title_name",
          "doctor.first_name AS first_name",
          "doctor.middle_name AS middle_name",
          "doctor.last_name AS last_name",
          "doctor.gender AS gender",
          "slug.slug AS slug",
          "facilitySlug.slug AS facilitySlug",
          "doctor.bio AS bio",
          "doctor.autogenerated_bio AS autogenerated_bio",
          "doctor.city_id AS city_id",
          "doctor.promotion AS promotion",
          "doctor.start_year AS start_year",
          "city.name AS city_name",
          "JSON_ARRAYAGG(doctorMembership.name)as memberships",
          "COALESCE(JSON_ARRAYAGG(JSON_OBJECT('name', docAward.name, 'year', docAward.year)))as awards",
          "JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
          "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
          "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
          "JSON_ARRAYAGG(JSON_OBJECT( 'facility_name', facility.name, 'facility_slug', facilitySlug.slug, 'area', facilityArea.name, 'city', facilityCity.name, 'area_slug', areaSlug.slug, 'city_slug', citySlug.slug)) AS visits",
        ])
        .where("doctor.id = :id", { id: doctorId })
        .leftJoin("doctor.doctor_education", "docEducation")
        .leftJoin("doctor.doctor_experience", "doctorExperience")
        .leftJoin("doctor.doctor_membership", "doctorMembership")
        .leftJoin("doctor.doctor_award", "docAward")
        .leftJoin("doctor.doctor_registration", "docRegistration")
        .leftJoin("doctor.city", "city")
        .leftJoin("doctor.doctor_visits", "docVisits")
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = :doctorId AND slug.sluggable_type = 'Doctor'",
          { doctorId }
        )
        .leftJoin("docVisits.facility", "facility")
        .leftJoin("facility.city", "facilityCity")
        .leftJoin(
          "facilityCity.slug",
          "citySlug",
          "citySlug.sluggable_type = 'City'"
        )

        .leftJoin("facility.area", "facilityArea")
        .leftJoin(
          "facilityArea.slug",
          "areaSlug",
          "areaSlug.sluggable_type = 'Area'"
        )
        .leftJoin(
          "facility.slug",
          "facilitySlug",
          "facilitySlug.sluggable_type = 'Facility' "
        )
        .getRawOne();

      doctorObj.specializations = await this.getDoctorSpecializations(doctorId);

      doctorObj.memberships = [...new Set(doctorObj.memberships)];

      doctorObj.awards = _.uniqBy(
        doctorObj?.awards,
        function (obj: { name: string; year: string }) {
          return obj.name;
        }
      ).map((award) => {
        return {
          name: award.name,
          year: award.year,
        };
      });

      doctorObj.registrations = _.uniqBy(
        doctorObj?.registrations,
        function (obj: {
          council_name: string;
          year_registered: string;
          registration_number: string;
        }) {
          return obj.registration_number;
        }
      ).map((registration) => {
        return {
          council_name: registration.council_name,
          year_registered: registration.year_registered,
          registration_number: registration.registration_number,
        };
      });

      doctorObj.educations = _.uniqBy(
        doctorObj?.educations,
        function (obj: {
          field_of_study: string;
          course: string;
          college: string;
          graduation_year: string;
        }) {
          return obj.course;
        }
      ).map((education) => {
        return {
          field_of_study: education.field_of_study,
          course: education.course,
          college: education.college,
          graduation_year: education.graduation_year,
        };
      });

      doctorObj.experience = _.uniqBy(
        doctorObj?.experience,
        function (obj: {
          role: string;
          organization: string;
          started_at: string;
          ended_at: string;
        }) {
          return obj.organization;
        }
      ).map((experience) => {
        return {
          role: experience.role,
          organization: experience.organization,
          started_at: experience.started_at,
          ended_at: experience.ended_at,
        };
      });

      doctorObj.visits = _.uniqBy(
        doctorObj?.visits,
        function (obj: {
          facility_name: string;
          facility_slug: string;
          area: string;
          area_slug: string;
          city: string;
          city_slug: string;
        }) {
          return obj.facility_name;
        }
      ).map((facility) => {
        return {
          facility_name: facility.facility_name,
          facility_slug: facility.facility_slug,
          area_name: facility.area,
          area_slug: facility.area_slug,
          city_name: facility.city,
          city_slug: facility.city_slug,
        };
      });

      const awards_data = await this.stringifyArray(
        doctorObj?.awards,
        "awards"
      );
      const education_data = await this.stringifyArray(
        doctorObj?.educations,
        "education"
      );
      const specialization_data = await this.stringifyArray(
        doctorObj?.specializations,
        "specialization"
      );
      const facilities_data = await this.stringifyArray(
        doctorObj?.visits,
        "facilities"
      );
      const membership_data = await this.stringifyArray(
        doctorObj?.memberships,
        "memberships"
      );

      const obj: any = {
        fullName: `${doctorObj?.title_name} ${doctorObj?.first_name}${
          doctorObj?.middle_name ? " " + doctorObj?.middle_name : ""
        } ${doctorObj?.last_name}`,
        he_she: doctorObj?.gender === "Female" ? "She" : "He",
        he_she_lower: doctorObj?.gender === "Female" ? "she" : "he",
        his_her: doctorObj?.gender === "Female" ? "her" : "his",
        his_her_upper: doctorObj?.gender === "Female" ? "Her" : "His",
        total_exp: `${new Date().getFullYear() - doctorObj?.start_year} ${
          new Date().getFullYear() - doctorObj?.start_year === 1
            ? "year"
            : "years"
        }`,
        city: doctorObj.city_name ? doctorObj.city_name : "",
        website: doctorObj?.website,
        awards_data: awards_data,
        education_data: education_data,
        specialization_data:
          specialization_data.length > 0 ? specialization_data : "doctor",
        facilities_data: facilities_data,
        membership_data: membership_data,
      };

      const Modules = {
        CS_Template_1: {
          intro: `${obj?.fullName} is a renowned ${obj?.specialization_data} in ${obj?.city}.`,
          awards: ` ${obj?.he_she} has been awarded ${obj?.awards_data}.`,
          education: ` ${obj?.he_she} has completed ${obj?.his_her} ${obj?.education_data}.`,
          experience: ` ${obj?.he_she} has ${obj?.total_exp} of experience in medical field.`,
          facilities: ` ${obj?.he_she} currently practices at ${obj?.facilities_data}.`,
          memberships: ` ${obj?.he_she} is a prominent member of ${obj?.membership_data}.`,
        },
        CS_Template_2: {
          intro: `${obj?.fullName} is a highly skilled ${obj?.specialization_data} in ${obj?.city}.`,
          awards: ` For ${obj?.his_her} contribution in the medical field ${obj?.he_she_lower} has been awarded ${obj?.awards_data}.`,
          education: ` ${obj?.he_she} has done ${obj?.his_her} ${obj?.education_data}.`,
          experience: ` ${obj?.he_she} holds an experience of ${obj?.total_exp} in medical field.`,
          facilities: ` ${obj?.he_she} currently consults at ${obj?.facilities_data}.`,
          memberships: ` ${obj?.he_she} is a honorable member of ${obj?.membership_data}.`,
        },
        CS_Template_3: {
          intro: `${obj?.fullName} is a reputed ${obj?.specialization_data} in ${obj?.city} with over ${obj?.total_exp} of experience.`,
          awards: ` ${obj?.he_she} has been bestowed with ${obj?.awards_data}.`,
          education: ` ${obj?.he_she} has pursued ${obj?.his_her} ${obj?.education_data}.`,
          experience: ``,
          facilities: ` ${obj?.he_she} currently practices at ${obj?.facilities_data}.`,
          memberships: ` ${obj?.he_she} holds membership of ${obj?.membership_data}.`,
        },
        CS_Template_4: {
          intro: `${obj?.fullName} is one of the most esteemed ${obj?.specialization_data} in ${obj?.city}.`,
          awards: ` ${obj?.he_she} has been been honored with ${obj?.awards_data}.`,
          education: ` ${obj?.he_she} has completed ${obj?.his_her} ${obj?.education_data}.`,
          experience: `${obj?.he_she} holds an experience of ${obj?.total_exp} in medical field.`,
          facilities: ` ${obj?.he_she} carries ${obj?.his_her} medicinal practice at ${obj?.facilities_data}.`,
          memberships: ` ${obj?.he_she} is a respected member of ${obj?.membership_data}.`,
        },
      };
      let bio: any = [];
      const bioAttribute = Modules[doctorObj.bio];

      bio = bioAttribute?.intro
        ? bioAttribute.intro
        : "" +
          (awards_data ? bioAttribute?.awards : "") +
          (education_data ? bioAttribute?.education : "") +
          (facilities_data ? bioAttribute?.facilities : "") +
          (membership_data ? bioAttribute?.memberships : "");
      return bio;
    } catch (error) {
      throw error;
    }
  }

  async convertYearToNumber(year: string) {
    if (year) {
      const base64Year = year.substring(14);
      const numberYear = Buffer.from(base64Year, "base64").toString("ascii");
      return numberYear;
    } else {
      return "";
    }
  }

  async stringifyArray(array, type: string) {
    try {
      if (!array) {
        return "";
      }

      const arr: any = [];
      let year: any;
      for (const value of array) {
        switch (type) {
          case "awards":
            const AWD = value?.name?.split(" ");
            const lastWord = AWD
              ? AWD[AWD?.length - 1].indexOf("award") > -1
                ? ""
                : " award"
              : "";

            year = await this.convertYearToNumber(value?.year);

            if (value?.name)
              arr.push(
                `${value?.name?.charAt(0).toUpperCase()}${value?.name?.slice(
                  1
                )} - ${year}${lastWord}`
              );
            break;

          case "education":
            if (value?.course && value?.college && value?.graduation_year) {
              year = await this.convertYearToNumber(value?.graduation_year);
              arr.push(
                `${value?.course
                  ?.charAt(0)
                  .toUpperCase()}${value?.course?.slice(1)} from ${
                  value?.college
                } in ${year}`
              );
            }
            break;

          case "specialization":
            if (value?.adjective)
              arr.push(
                value?.adjective?.charAt(0).toUpperCase() +
                  value?.adjective?.slice(1)
              );
            break;

          case "facilities":
            if (value?.area_name) {
              arr.push(
                `${value?.facility_name
                  .charAt(0)
                  .toUpperCase()}${value?.facility_name.slice(1)} in ${
                  value?.area_name?.charAt(0).toUpperCase() +
                  value?.area_name?.slice(1)
                }(${
                  value?.city_name?.charAt(0).toUpperCase() +
                  value?.city_name?.slice(1)
                })`
              );
            } else {
              arr.push(
                value?.facility_name?.charAt(0).toUpperCase() +
                  value?.facility_name?.slice(1)
              );
            }
            break;

          case "memberships":
            if (value?.name)
              arr.push(value?.charAt(0).toUpperCase() + value?.slice(1));
            break;
        }
      }

      if (arr.length > 2) {
        let str = arr.join(", ");
        str = this.strLReplace(", ", " and ", arr);
        return str;
      } else {
        return arr.join(" and ");
      }
    } catch (error) {
      throw error;
    }
  }

  strLReplace(search: string, replace: string, subject: string): string {
    const pos = subject.lastIndexOf(search);
    if (pos !== -1) {
      subject =
        subject.substring(0, pos) +
        replace +
        subject.substring(pos + search.length);
    }
    return subject;
  }

  async getFacilitiesVisited(facilities: { [key: string]: any }[]) {
    try {
      let result: any = facilities.map(async (facility) => {
        return {
          id: facility?.id,
          name: facility?.name,
          slug: facility?.slug,
          url:
            facility?.type && facility?.slug
              ? `/${lowerCase(facility?.type)}/${facility?.slug}`
              : null,
          fee: facility.fee,
          map_link:
            facility?.latitude && facility?.longitude
              ? `https://www.google.com/maps?sadd=My+Location&dadd=${facility?.latitude},${facility?.longitude}`
              : null,
          city: {
            name: facility?.city_name,
            slug: (await this.slugRepo.getSlugOfCity(facility?.city_id))?.slug,
          },
          area: {
            name: (await this.areaRepo.getAreaById(facility?.area_id))?.name,
            slug: (await this.slugRepo.getSlugOfArea(facility?.area_id))?.slug,
          },
          on_call: facility.on_call,
          availability:
            this.getAvailabilityAttribute(facility.visiting_hours) || null,
        };
      });

      result = await Promise.all(result);

      return result;
    } catch (error: any) {
      throw error;
    }
  }
  //Profile
  async getDoctorBySlug(page: Page, x_public_url: string, doctorSlug: string) {
    try {
      this.customPage = page;
      const doctor = await this.doctorRepo.getDoctorBySlug(doctorSlug);
      doctor.memberships = [...new Set(doctor.memberships)];
      doctor.emails = [...new Set(doctor.emails)];
      doctor.phones = [...new Set(doctor.phones)];
      doctor.facilitySlug = [...new Set(doctor.facilitySlug)];

      doctor.awards = _.uniqBy(
        doctor?.awards,
        function (obj: { name: string; year: string }) {
          return obj.name;
        }
      );
      for (const award of doctor?.awards) {
        award.year = award?.year
          ? await this.convertYearToNumber(award?.year)
          : null;
      }

      doctor.registrations = _.uniqBy(
        doctor?.registrations,
        function (obj: {
          council_name: string;
          year_registered: string;
          registration_number: string;
        }) {
          return obj.registration_number;
        }
      );
      for (const registration of doctor?.registrations) {
        registration.year_registered = registration?.year_registered
          ? await this.convertYearToNumber(registration?.year_registered)
          : null;
      }

      doctor.citations = _.uniqBy(
        doctor?.citations,
        function (obj: {
          paper_name: string;
          paper_link: string;
          published_year: string;
        }) {
          return obj.paper_name;
        }
      );
      for (const citation of doctor?.citations) {
        citation.published_year = citation?.published_year
          ? await this.convertYearToNumber(citation?.published_year)
          : null;
      }

      doctor.educations = _.uniqBy(
        doctor?.educations,
        function (obj: {
          field_of_study: string;
          course: string;
          college: string;
          graduation_year: string;
        }) {
          return obj.course;
        }
      );
      for (const education of doctor?.educations) {
        education.graduation_year = education?.graduation_year
          ? await this.convertYearToNumber(education?.graduation_year)
          : null;
      }

      doctor.experience = _.uniqBy(
        doctor?.experience,
        function (obj: {
          role: string;
          organization: string;
          started_at: string;
          ended_at: string;
        }) {
          return obj.organization;
        }
      );
      for (const experience of doctor?.experience) {
        experience.started_at = experience?.started_at
          ? await this.convertYearToNumber(experience?.started_at)
          : null;
        experience.ended_at = experience?.ended_at
          ? await this.convertYearToNumber(experience?.ended_at)
          : null;
      }

      let result: any = {
        id: doctor?.id,
        full_name: doctor?.middle_name
          ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name}`
          : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name}`,
        slug: doctorSlug,
        url: `/doctor/${doctorSlug}`,
        gender: doctor?.gender,
        bio: await this.getDoctorBio(doctor?.id),
        promotion: doctor?.promotion ? true : false,
        website: doctor?.website,
        display_picture: doctor?.media
          ? {
              url: getImageUrl(doctor.media, "facility_profile_desktop"),
              alt_text: `${doctor.first_name}'s logo`,
            }
          : {},
        calling_number: doctor?.phones[0] || null,
        emails: doctor?.emails[0] || null,
        phones: doctor?.phones[0] || null,
        answers: await this.getAnswersOfDoctor(doctor?.id),
        memberships: doctor?.memberships[0] ? doctor?.memberships : [],
        awards: doctor?.awards[0]?.name ? doctor?.awards : [],
        registrations: doctor?.registrations[0].registration_number
          ? doctor?.registrations
          : [],
        citations: doctor?.citations[0]?.paper_name ? doctor?.citations : [],
        city: { name: doctor?.city_name, slug: doctor?.city_slug },
        educations: doctor?.educations[0]?.course ? doctor?.educations : [],
        experience: this.getDoctorExperience(doctor?.start_year),
        experiences: doctor?.experience[0]?.role ? doctor?.experience : [],
        specializations: await this.getDoctorSpecializations(doctor?.id),
        services: await this.getDoctorServices(doctor?.id),
      };

      const facilities = await this.getFacility(
        page,
        doctor?.facilitySlug,
        doctorSlug
      );

      return {
        doctor: result,
        facilities: facilities,
        title: this.customPage?.title
          ? this.customPage.title
          : result?.specializations?.length > 0
          ? `${result?.full_name} - ${result?.specializations[0].adjective} in ${doctor?.city_name} | ClinicSpots`
          : `${result?.full_name} - ${doctor?.city_name} | ClinicSpots`,
        description: this.getPageDescription(
          result?.full_name,
          result?.specializations[0],
          doctor?.city_name,
          facilities[0].name
        ),
        canonical_url: await this.canonical_url(x_public_url),
        keyword: !this.customPage?.meta_data["keywords"]
          ? "demo"
          : this.customPage?.meta_data["keywords"].join(),
        lead_form_source: this.getLeadFormSource(
          doctor.city_slug,
          result.specializations,
          doctorSlug
        ),
        contact_number: doctor?.promotion ? doctor?.phone : "+91-8451897419",
        breadcrumbs: this.getBreadcrumbs(
          result.full_name,
          result?.specializations,
          doctorSlug,
          doctor?.city_name,
          doctor?.city_slug
        ),
        specialization_links: this.getSpecializationLinks(
          result.specializations,
          doctor?.city_slug
        ),
        relevant_links: this.getRelevantLinks(
          result.specializations,
          facilities
        ),
      };
    } catch (error: any) {
      throw error;
    }
  }

  getDoctorExperience(start_year: number) {
    const experienceYear = new Date().getFullYear() - start_year;
    return experienceYear > 1
      ? `${experienceYear} years of experience`
      : `${experienceYear} year of experience`;
  }

  async getAnswersOfDoctor(doctorId: number) {
    try {
      const answers = await getQueryManager()
        .createQueryBuilder(Answer, "answer")
        .select([
          "answer.body AS answer",
          "question.body AS question",
          "quesSlug.slug AS slug",
          "question.patient_age as patient_age",
          "question.patient_gender as patient_gender",
        ])
        .innerJoin("answer.question", "question")
        .innerJoin(
          "question.slug",
          "quesSlug",
          "quesSlug.sluggable_type = 'Question'"
        )
        .where(
          "answer.author_id = :doctorId AND answer.author_type = 'Doctor' AND answer.status_id = 1 ",
          {
            doctorId: doctorId,
          }
        )
        .orderBy("answer.created_at", "DESC")
        .limit(10)
        .getRawMany();

      let arr: {
        body: string;
        question: {
          body: string;
          url: string;
          meta_text: string;
        };
      }[] = [];

      if (answers.length > 0) {
        answers.forEach((answer) => {
          let result = {
            body: "",
            question: {
              body: "",
              url: "",
              meta_text: "",
            },
          };
          result.body = answer?.answer;
          result.question.body = answer?.question;
          result.question.url = `/question/${answer?.slug}`;
          result.question.meta_text =
            answer?.patient_age && answer?.patient_gender
              ? `${answer?.patient_gender} | ${answer?.patient_age} `
              : "";
          arr.push(result);
        });
      }
      return arr;
    } catch (error: any) {
      throw error;
    }
  }

  getRelevantLinks(
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    facilities: Facility[]
  ) {
    try {
      let result = {
        label: "Relevant Pages",
        links: {},
      };
      specializations.forEach((specialization) => {
        facilities.forEach((facility) => {
          if (
            specialization?.slug &&
            facility?.city?.slug &&
            facility?.area?.slug
          ) {
            if (Object.keys(result.links).length >= 5) return result;
            result.links[
              `${specialization.adjective} in ${facility.area.name}`
            ] = `/${specialization.slug}/${facility.city.slug}/${facility.area.slug}`;
          } else if (specialization?.slug && facility?.city?.slug) {
            if (Object.keys(result.links).length >= 5) return result;
            result.links[
              `${specialization.adjective} in ${facility.city.name}`
            ] = `/${specialization.slug}/${facility.city.slug}`;
          }
        });
      });
      facilities.forEach((facility) => {
        //TODO (fix this)
        //@ts-ignore
        if (facility?.area?.nearby_localities) {
          //TODO (fix this)
          //@ts-ignore
          facility.area.nearby_localities.forEach((nearbyArea) => {
            if (
              nearbyArea?.slug &&
              facility?.city?.slug &&
              specializations[0]?.slug
            ) {
              if (Object.keys(result.links).length >= 5) return result;
              result.links[
                `${specializations[0].adjective} in ${nearbyArea.name}`
              ] = `/${specializations[0].slug}/${facility.city.slug}/${nearbyArea.slug}`;
            }
          });
        }
      });

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  getSpecializationLinks(
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    citySlug: string
  ) {
    try {
      let result = {
        label: null,
        links: {},
      };
      specializations.forEach((specialization) => {
        result.links[
          `${specialization.adjective}`
        ] = `/${specialization.slug}/${citySlug}`;
      });
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  getBreadcrumbs(
    full_name: string,
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    doctor_slug: string,
    city_name: string,
    city_slug: string
  ) {
    try {
      let breadcrumbs = {};
      if (specializations.length > 0) {
        breadcrumbs["Home"] = "/";
        breadcrumbs[specializations[0].adjective + " in " + city_name] =
          "/" + specializations[0].slug + "/" + city_slug;
        breadcrumbs[full_name] = doctor_slug;
      } else {
        breadcrumbs["Home"] = "/";
        breadcrumbs[full_name] = doctor_slug;
      }
      return breadcrumbs;
    } catch (error: any) {
      throw error;
    }
  }

  getLeadFormSource(
    city_slug: string,
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    doctor_slug: string
  ) {
    try {
      let lead_form_source = {
        source: "",
        service: null,
        specialization: {
          id: 0,
          name: "",
        },
      };
      lead_form_source.source = `${city_slug}-${doctor_slug}`;
      if (specializations.length >= 1) {
        lead_form_source.specialization.name = specializations[0].adjective;
        lead_form_source.specialization.id = specializations[0].id;
      }

      return lead_form_source;
    } catch (error: any) {
      throw error;
    }
  }

  async canonical_url(x_public_url: string) {
    const frontendHost = config.app.frontend_host;
    const frontendPath = x_public_url;

    return this.customPage?.canonical || `${frontendHost}${frontendPath || ""}`;
  }

  getPageDescription(
    doctor_name: string,
    specialization: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    },
    city_name: string,
    facility_name: string
  ) {
    try {
      if (this.customPage?.description) {
        return this.customPage.description;
      } else if (specialization) {
        if (facility_name) {
          return `${doctor_name} - ${specialization.adjective} in ${city_name}. View education, awards, and specialities for ${doctor_name}. Associated with ${facility_name}.`;
        }
        return `${doctor_name} - ${specialization.adjective} in ${city_name}. View education, awards, and specialities for ${doctor_name}.`;
      } else {
        if (facility_name) {
          return `${doctor_name} - ${city_name}. View education, awards, and specialities for ${doctor_name}. Associated with ${facility_name}.`;
        }
        return `${doctor_name} - ${city_name}. View education, awards, and specialities for ${doctor_name}.`;
      }
      //TODO(if any error occurs then write this code by changing the if conditions)

      // if (isset($doctor->visits[0])) {
      // 	return "{$doctor->full_name} - {$doctor->specializations[0]->adjective} in {$doctor->city->name}. View education, awards, and specialities for {$doctor->full_name}. Associated with {$doctor->visits[0]->name}.";
      // }
      // return "{$doctor->full_name} - {$doctor->specializations[0]->adjective} in {$doctor->city->name}. View education, awards, and specialities for {$doctor->full_name}";
    } catch (error: any) {
      throw error;
    }
  }

  async getFacility(page: Page, facilitySlugs: string[], doctorSlug: string) {
    try {
      let result: Facility[] = [];

      for (let facilitySlug of facilitySlugs) {
        let obj: any = {};
        const facility = await this.facilityRepo.profile(page, facilitySlug);

        const Logo = _.uniqBy(
          facility?.media,
          function (obj: { name: string; purpose: string }) {
            return obj.name;
          }
        ).filter((obj) => {
          return obj.purpose === "logo";
        });

        obj.logo =
          Logo.length > 0
            ? {
                url: getImageUrl(Logo?.[0]?.name, "facility_profile_desktop"),
                alt_text: `${facility.name}'s logo`,
              }
            : {};

        obj.id = facility?.id;
        obj.name = facility?.name;
        obj.url = `/${_.toLower(facility.type)}/${facility?.slug}`;
        obj.slug = facility?.slug;
        let fullAddress = " ";
        if (facility?.address_line) fullAddress = `${facility?.address_line}`;

        if (facility?.additional_address_line && fullAddress.length > 0)
          fullAddress = `${fullAddress}, ${facility?.additional_address_line}`;

        if (facility?.additional_address_line && fullAddress.length === 0)
          fullAddress = `${facility?.additional_address_line}`;

        if (facility?.landmark && fullAddress.length > 0)
          fullAddress = `${fullAddress}, ${facility?.landmark}`;

        if (facility?.landmark && fullAddress.length === 0)
          fullAddress = `${facility?.landmark}`;
        obj.full_address = fullAddress;
        obj.calling_number = facility?.phone;
        obj.map_link =
          facility?.latitude && facility?.longitude
            ? `https://www.google.com/maps?saddr=My+Location&daddr=${facility?.latitude},${facility?.longitude}`
            : null;
        obj.is_published = facility?.status_id === 1 ? true : false;

        obj.city = {
          name: facility?.city_name,
          slug: (await this.slugRepo.getSlugOfCity(facility?.city_id))?.slug,
        };
        obj.area = {};
        obj.area.name = facility?.area?.name;
        obj.area.slug = (
          await this.slugRepo.getSlugOfArea(facility?.area_id)
        )?.slug;
        obj.area.city = {};
        obj.area.city["name"] = facility?.city_name;
        obj.area.nearby_localities =
          facility?.area?.meta_data?.nearby_localities;

        let doctor = await getQueryManager()
          .createQueryBuilder(DoctorVisit, "dv")
          .select([
            "dv.fee AS fee",
            "dv.on_call AS on_call",
            "dv.visiting_hours AS visiting_hours",
            "slug.slug AS slug",
          ])
          .innerJoin("dv.doctor", "doctor", "doctor.id = dv.doctor_id")
          .innerJoin("doctor.slug", "slug", "slug.sluggable_type ='Doctor'")
          .where("slug.slug = :slug", { slug: doctorSlug })

          .getRawMany();

        doctor = doctor.map((obj) => {
          return {
            on_call: obj.on_call === 1 ? true : false,
            visiting_hours: obj.visiting_hours.display,
            availability: this.getAvailabilityAttribute(obj.visiting_hours),
            ..._.omit(obj, ["on_call", "visiting_hours", "availability"]),
          };
        });
        obj.fee = doctor[0].fee;
        obj.on_call = doctor[0].on_call;
        obj.visiting_hours = doctor[0].visiting_hours;
        obj.availability = doctor[0].availability;

        result.push(obj);
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }
  //todo(type of time12 variable)
  convertTime12to24 = (time12h: any) => {
    const [time, modifier] = time12h.split(" ");

    let [hours, minutes] = time.split(":");

    if (hours === "12") {
      hours = "00";
    }

    if (modifier === "pm") {
      hours = parseInt(hours, 10) + 12;
    }

    return `${hours}:${minutes}`;
  };

  find_available_now(times) {
    try {
      let flag = false;
      let now = new Date();
      let last_leaving_time = 0;
      let temp_array = {};
      let text = now.toLocaleTimeString();
      let currentTimeIn24hrs = this.convertTime12to24(text);
      let currentTimeInMilliSeconds =
        Number(currentTimeIn24hrs.split(":")[0]) * 60 * 60 * 1000 +
        Number(currentTimeIn24hrs.split(":")[1]) * 60 * 1000;
      times.forEach((time) => {
        let vis = this.convertTime12to24(time.visiting_time);

        let lea = this.convertTime12to24(time.leaving_time);
        let visiting_time =
          Number(vis.split(":")[0]) * 60 * 60 * 1000 +
          Number(vis.split(":")[1]) * 60 * 1000;
        let leaving_time =
          Number(lea.split(":")[0]) * 60 * 60 * 1000 +
          Number(lea.split(":")[1]) * 60 * 1000;

        if (
          visiting_time <= currentTimeInMilliSeconds &&
          currentTimeInMilliSeconds <= leaving_time
        ) {
          if (leaving_time - currentTimeInMilliSeconds > 7200000) {
            temp_array = { message: "Available Now" };
          } else {
            temp_array = {
              message: `Available till ${time.leaving_time}`,
            };
          }
          flag = true;
        }
        last_leaving_time =
          leaving_time > last_leaving_time ? leaving_time : last_leaving_time;
      });
      if (!flag) {
        if (currentTimeInMilliSeconds > last_leaving_time) {
          temp_array = {
            message: "Visits next on",
          };
        } else {
          temp_array = {
            message: "Available today",
            time: times,
          };
        }
      }

      return temp_array;
    } catch (error: any) {
      throw error;
    }
  }

  getAvailabilityAttribute(visiting_hours) {
    try {
      let result = {};
      if (visiting_hours?.available) {
        let todayDate = new Date();
        /** For sorting open hours in order */
        let days: any = [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ]; // Defining the order of days in a week
        let todayDay = days[todayDate.getDay()];
        let flag = true;

        if (visiting_hours.available[todayDay]) {
          let result: any = this.find_available_now(
            visiting_hours.available[todayDay]
          );
          if (result.message == "Visits next on") {
            flag = false;
          }
        }
        let daysNew = [];
        if (!visiting_hours.available[todayDay] || flag == false) {
          daysNew = daysNew.concat(
            days.slice(todayDate.getDay() + 1, days.length),
            days.slice(0, todayDate.getDay())
          );

          for (let i = 0; i < daysNew.length; i++) {
            if (visiting_hours.available[daysNew[i]]) {
              result = {
                message: "Next available - " + daysNew[i],
                time: visiting_hours.available[daysNew[i]],
              };
              break;
            }
          }
        }
      }

      return Object.keys(result).length > 0 ? result : null;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorSpecializations(doctorId: number) {
    try {
      const specializations = await getQueryManager()
        .createQueryBuilder(SpecializationOwner, "specOwner")
        .select([
          // "specOwner.id",
          "spec.id as id",
          "spec.name as name",
          "spec.common_name as common_name",
          "spec.adjective as adjective",
          "spec.description as description",
          "slug.slug as slug",
        ])
        .leftJoin(
          Specialization,
          "spec",
          "spec.id = specOwner.specialization_id"
        )
        .where(
          "specOwner.specialization_owners_id = :doctorId AND specOwner.specialization_owners_type = 'Doctor'",
          { doctorId }
        )
        .leftJoin("spec.slug", "slug", "slug.sluggable_type = 'Specialization'")
        .getRawMany();
      return specializations;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorServices(doctorId: number) {
    try {
      const specializations = await getQueryManager()
        .createQueryBuilder(ServiceProvider, "serProvider")
        .select(["service.name as name", "service.description as description"])
        .leftJoin(Service, "service", "service.id = serProvider.service_id")
        .where(
          "serProvider.service_providers_id = :doctorId AND serProvider.service_providers_type = 'Doctor'",
          { doctorId }
        )
        .getRawMany();
      return specializations;
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * ---------------------------
   * For Mobile App ------------
   * ---------------------------
   */
  getAreaDoctorIds(areaId: number, specializationId: number, doctorId: number) {
    return this.doctorRepo.getAreaDoctorIds(areaId, specializationId, doctorId);
  }

  getListingPages(doctorId: number) {
    return this.doctorRepo.getListingPages(doctorId);
  }
}

export default DoctorService;
