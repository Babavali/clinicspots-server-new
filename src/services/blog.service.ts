import _ from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Slug,
  City,
  Specialization,
  Categorizable,
  Cost,
  Page,
  Service,
  Faq,
  Taggable,
  Blog,
  Doctor,
  Translation,
  State,
  Country,
} from "../entity";
import { PageOptionsDto } from "../dtos";
import { NotFound } from "../exceptions";
import { getCanonicalUrl } from "./canonical.service";
import { redisClient } from "../loaders/redis";
import {
  ASSISTED_KEYS,
  REDIS_KEYS,
} from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
class BlogService {
  protected blogRepo = container.cradle.blogRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepo = container.cradle.leadRepository;
  protected docService = container.cradle.doctorService;
  protected doctorRepo = container.cradle.doctorRepo;
  protected facilityRepo = container.cradle.facilityRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected countryRepo = container.cradle.countryRepository;
  protected cityRepo = container.cradle.cityRepository;
  protected costRepo = container.cradle.costRepository;
  protected specRepo = container.cradle.specializationRepo;
  protected quesAnsRepo = container.cradle.quesAnsRepository;

  async blogListing(
    customPage: Page,
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const blogs = await this.blogRepo.getBlogListing(pageOptionsDto);

      const blogsArray = await Promise.all(
        blogs.data.map(async (blog) => {
          blog.category_obj = _.uniqBy(
            blog.category_obj,
            function (obj: { name: string; slug: string; id: number }) {
              return obj.name;
            }
          ).map((category) => {
            return {
              name: category.name,
              slug: category.slug,
              id: category.id,
            };
          });
          return {
            type: blog?.type,
            slug: blog?.slug || null,
            url: `/blog/${blog?.slug}`,
            title: blog?.title,
            description: blog?.description,
            banner: blog?.banner_name
              ? {
                  url: getImageUrl(blog?.banner_name) || null,
                  alt_text: `Blog Banner Image`,
                }
              : {
                  url: null,
                  alt_text: `Blog Banner Image`,
                },
            author: {
              full_name: `${blog?.author.first_name} ${blog?.author.last_name}`,
              title: blog?.author.title,
              type: blog?.author_type,
            },
            medical_reviewer: {
              full_name: blog?.doctor?.first_name
                ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`
                : null,
              url: blog?.doctor?.slug ? `/doctor/${blog?.doctor?.slug}` : null,
              gender: blog?.doctor?.gender,
              experiences: null,

              display_picture: blog?.doctor?.doctor_image
                ? {
                    url: getImageUrl(blog.doctor.doctor_image),
                    alt_text: `${blog?.doctor?.first_name}'s image`,
                  }
                : {
                    url: null,
                    alt_text: `Medical Reviewer's Display Picture`,
                  },
            },

            categories: _.map(blog?.category_obj, "name"),
            created_at: this.getLastAnsweredAttribute(
              new Date(blog?.created_at)
            ),
          };
        })
      );
      return {
        blogs: blogsArray,
        title:
          "ClinicSpots Blogs - Read Medical Related Services, Treatments & know the Costs",
        description:
          "Find articles related to medical surgeries around the world, descriptions of treatments and services, statistics and costs.",
        page_heading:
          "ClinicSpots Blogs - Read Medical Related Services, Treatments & know the Costs",
        page_description:
          "Find articles related to medical surgeries in India, descriptions of treatments and services, statistics and costs.",
        breadcrumbs: {
          Home: "/",
          Blogs: "/blogs",
        },
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        lead_form_source: {
          source: "blogs",
          service: null,
          specialization: null,
        },
        meta_data: blogs.meta,
      };
    } catch (error) {
      throw error;
    }
  }

  async blogPage(
    lang_code: string,
    customPage: Page,
    xPublicUrl: string,
    blogSlug: string
  ) {
    try {
      let blog = await this.blogRepo.getBlogBySlug(blogSlug);

      /**
       * If Blog not found then maybe it's deleted and redirected
       * to another Page. So, we will find into custom pages table
       */
      if (!blog?.id && customPage?.id) {
        blog = await this.blogRepo.getRedirectedBlogByCustomPage(
          customPage?.id
        );
      }

      /**
       * If we neither find blog in blogs nor in custom pages
       */

      if (!blog?.id) {
        throw new NotFound({ message: "Page not found" });
      }

      blog.categories = _.uniqBy(
        blog?.categories,
        function (obj: { name: string; slug: string; id: number }) {
          return obj.name;
        }
      ).map((category) => {
        return {
          name: category.name,
          slug: category.slug,
          id: category.id,
        };
      });

      blog.categories = blog?.categories?.filter(
        (category) => category.id !== null
      );
      blog.category_ids = _.map(blog?.categories, "id");

      blog.tag = blog?.tag?.filter((tag) => tag.tag_id != null);
      blog.tag = _.uniqBy(
        blog?.tag,
        function (obj: {
          tag_id: number;
          tag: string;
          type: string;
          id: number;
        }) {
          return obj.tag;
        }
      ).map((tag) => {
        return {
          tag_id: tag.tag_id,
          tag: tag.tag,
          type: tag.type,
          id: tag.id,
        };
      });

      if (blog?.doctor) {
        blog.doctor.educations = _.uniqBy(
          blog?.doctor?.educations,
          function (obj: {
            field_of_study: string;
            course: string;
            college: string;
            graduation_year: string;
          }) {
            return obj.course;
          }
        );

        for (const education of blog?.doctor?.educations) {
          education.graduation_year = education?.graduation_year
            ? await this.convertYearToNumber(education?.graduation_year)
            : null;
        }
      }
      let blogTitle = blog?.title;
      let blogDescription = blog?.description;
      let blogBody = blog?.body;
      if (lang_code !== "en") {
        // TODO (Migrate this code to Repo)
        const translatedBlogObj: any = await getQueryManager()
          .createQueryBuilder(Translation, "translation")
          .where(
            "translation.translatable_type = 'Blog' AND translation.translatable_id = :blogId",
            { blogId: blog?.id }
          )
          .andWhere("translation.language_code = :langCode", {
            langCode: lang_code,
          })
          .getOne();

        if (translatedBlogObj?.translation) {
          blogTitle = translatedBlogObj?.translation?.title;
          blogDescription = translatedBlogObj?.translation?.description;
          blogBody = translatedBlogObj?.translation?.body;
        }
      }

      let blogPage = {
        id: blog?.id,
        name: blog?.name,
        type: blog?.type,
        slug: blog?.slug || null,
        url: `/blog/${blog?.slug}`,
        title: blogTitle,
        category_id: blog?.categories[0]?.id ? blog?.categories[0].id : null,
        description: blogDescription,
        banner: blog?.banner_name
          ? {
              url: getImageUrl(blog.banner_name) || null,
              alt_text: `Blog Banner Image`,
            }
          : {
              url: null,
              alt_text: `Blog Banner Image`,
            },
        author: {
          full_name: `${blog?.author?.first_name} ${blog?.author?.last_name}`,
          title: blog?.author?.title,
        },
        medical_reviewer: {
          full_name: blog?.doctor?.first_name
            ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`
            : null,
          url: blog?.doctor?.slug ? `/doctor/${blog?.doctor?.slug}` : null,
          educations:
            blog?.doctor?.educations[0]?.course ||
            blog?.doctor?.educations[0]?.college ||
            blog?.doctor?.educations[0]?.year
              ? blog?.doctor?.educations
              : [],
          display_picture: blog?.doctor?.doctor_image
            ? {
                url: getImageUrl(
                  blog.doctor.doctor_image,
                  "doctor_profile_desktop"
                ),
                alt_text: `${blog?.doctor?.first_name}'s image`,
              }
            : {
                url: null,
                alt_text: `Medical Reviewer's Display Picture`,
              },
          bio: await this.getDoctorBio(blog?.doctor_id),
        },
        last_edit: this.getLastEditAttribute(
          new Date(blog?.updated_at),
          new Date(blog?.created_at)
        ),
        category: _.map(blog?.categories, "name"),
        body: blogBody,
        views_count: blog?.view_count,
      };

      return {
        blog: blogPage,
        title: blog?.title,
        description: blog?.description,
        breadcrumbs: {
          Home: "/",
          Blogs: "/blogs",
          [blog?.title]: customPage?.url,
        },
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        keywords: !customPage?.meta_data["keywords"]
          ? ""
          : customPage?.meta_data["keywords"].join(),
        isLeadFormDisabled:
          blog?.meta_data?.isLeadFormDisabled === true ? true : false,
        leadTemplates: await this.getLeadTemplates(blog?.body),
        lead_form_source: await this.getLeadFormSource(
          blog?.category_ids,
          blog?.slug
        ),
        parent_child_blogs: await this.getParentChildBlogs(
          blog?.category_ids,
          blog?.id
        ),
        related_faqs: await this.getRelatedFaqs(blog?.meta_data),
        faqs: await this.getFaq(_.map(blog?.tag, "id")),
        related_facility_listing: await this.getRelatedFacilityListing(
          blog?.category_ids,
          blog?.tag,
          blog?.categories
        ),
        related_questions: await this.getRelatedQuestions(
          blog?.category_ids,
          blog?.tag,
          blog?.categories
        ),
        related_cost_pages: await this.getRelatedCostPages(
          blog?.tag,
          blog?.category_ids
        ),
        related_doctor_listing: await this.getRelatedDoctorListing(
          blog?.category_ids,
          blog?.tag
        ),
        category_based_links: await this.getCategoryLinks(blog?.category_ids),
        specialization_based_links: await this.specializationBasedLinks(),
        service_based_links: await this.serviceBasedLinks(blog?.category_ids),
        location_based_hospital_links: await this.getLocationBasedHospitalLinks(
          blog?.category_ids
        ),
        location_based_doctor_links: await this.getLocationBasedDoctorLinks(
          blog?.category_ids
        ),
        top_facilities: await this.getTopFacilities(),
      };
    } catch (err) {
      throw err;
    }
  }

  async getTopFacilities() {
    try {
      let arr = {
        label: `Nearby Hospitals`,
        links: {},
      };
      let nearbyFacilities = await this.quesAnsRepo.getTopFacilities();

      nearbyFacilities = nearbyFacilities.map((obj) => {
        return (arr.links[obj?.name] = `/hospitals/${obj.slug}`);
      });
      return arr;
    } catch (error: any) {
      throw error;
    }
  }

  async getLocationBasedDoctorLinks(categoryIds: number[]) {
    try {
      const specializationObj =
        await this.categoryRepo.getSpecializationOfCategory(categoryIds[0]);

      return {
        label: "Other Searched Cities",
        links: {
          [`${specializationObj?.name}s in Mumbai`]: `/${specializationObj?.slug}/mumbai`,
          [`${specializationObj?.name}s in Delhi`]: `/${specializationObj?.slug}/delhi`,
          [`${specializationObj?.name}s in Bangalore`]: `/${specializationObj?.slug}/bangalore`,
          [`${specializationObj?.name}s in Chennai`]: `/${specializationObj?.slug}/chennai`,
          [`${specializationObj?.name}s in Hyderabad`]: `/${specializationObj?.slug}/hyderabad`,
          [`${specializationObj?.name}s in Pune`]: `/${specializationObj?.slug}/pune`,
          [`${specializationObj?.name}s in Ahmedabad`]: `/${specializationObj?.slug}/ahmedabad`,
          [`${specializationObj?.name}s in Kolkata`]: `/${specializationObj?.slug}/kolkata`,
          [`${specializationObj?.name}s in Noida`]: `/${specializationObj?.slug}/noida`,
          [`${specializationObj?.name}s in Gurgaon`]: `/${specializationObj?.slug}/gurgaon`,
        },
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getLocationBasedHospitalLinks(categoryIds: number[]) {
    try {
      const categoryObj = await this.categoryRepo.getCategoryById(
        categoryIds[0]
      );

      return {
        label: "Other Searched Cities",
        links: {
          [`${categoryObj?.category_name} Hospitals in Mumbai`]: `/hospitals/${categoryObj?.category_slug}/mumbai`,
          [`${categoryObj?.category_name} Hospitals in Delhi`]: `/hospitals/${categoryObj?.category_slug}/delhi`,
          [`${categoryObj?.category_name} Hospitals in Bangalore`]: `/hospitals/${categoryObj?.category_slug}/bangalore`,
          [`${categoryObj?.category_name} Hospitals in Chennai`]: `/hospitals/${categoryObj?.category_slug}/chennai`,
          [`${categoryObj?.category_name} Hospitals in Hyderabad`]: `/hospitals/${categoryObj?.category_slug}/hyderabad`,
          [`${categoryObj?.category_name} Hospitals in Pune`]: `/hospitals/${categoryObj?.category_slug}/pune`,
          [`${categoryObj?.category_name} Hospitals in Ahmedabad`]: `/hospitals/${categoryObj?.category_slug}/ahmedabad`,
          [`${categoryObj?.category_name} Hospitals in Kolkata`]: `/hospitals/${categoryObj?.category_slug}/kolkata`,
          [`${categoryObj?.category_name} Hospitals in Noida`]: `/hospitals/${categoryObj?.category_slug}/noida`,
          [`${categoryObj?.category_name} Hospitals in Gurgaon`]: `/hospitals/${categoryObj?.category_slug}/gurgaon`,
        },
      };
    } catch (error: any) {
      throw error;
    }
  }

  async serviceBasedLinks(category_ids: number[]) {
    try {
      let result: LooseObject = {
        label: "Other Searched Services",
        links: {},
      };
      const countryObj: Slug & Country = await this.countryRepo.getCountryById(
        101
      );

      const serviceIds: number[] =
        await this.categoryRepo.getCategoryServiceIds(category_ids[0]);
      const services = await this.doctorRepo.getServicesBasedLinksOfCountry(
        101,
        serviceIds
      );
      services.forEach((service) => {
        result.links[
          `${service?.service_name} in ${countryObj?.name}`
        ] = `/${service.slug}/${countryObj?.slug}`;
      });
      return result;
    } catch (err) {
      throw err;
    }
  }

  async specializationBasedLinks() {
    try {
      let result: LooseObject = {
        label: "Other Searched Doctor Specializations",
        links: {},
      };
      const countryObj: Slug & Country = await this.countryRepo.getCountryById(
        101
      );

      const costPages = await this.costRepo.getCountryCategoryIds(
        countryObj?.id
      );
      let categoryIds: number[] = [];
      for (const costPage of costPages) {
        if (costPage?.meta_data?.category?.id)
          categoryIds.push(costPage?.meta_data?.category?.id);
      }
      //remove duplicates from array of category ids
      categoryIds = [...new Set(categoryIds)];

      let specIds: number[] = [];
      for (let index = 0; index < categoryIds.length; index++) {
        const element = categoryIds[index];
        specIds.push(
          ...(await this.categoryRepo.getCategorySpecializationIds(element))
        );
      }
      // Remove duplicate specialization ids if present
      specIds = [...new Set(specIds)];
      const specializations =
        await this.facilityRepo.getSpecializationBasedLinksOnCountryBasis(
          countryObj?.id,
          specIds
        );

      specializations.forEach((specialization) => {
        result.links[
          `${specialization?.specialization_name}s in ${countryObj?.name}`
        ] = `/${specialization.slug}/${countryObj?.slug}`;
      });
      return result;
    } catch (err) {
      throw err;
    }
  }

  async getCategoryLinks(category_ids: number[]) {
    try {
      let result: LooseObject = {
        label: "Other Searched Category Hospitals",
        links: {},
      };
      const countryObj: Slug & Country = await this.countryRepo.getCountryById(
        101
      );

      const costPages: Page[] = await this.costRepo.getCountryCategoryIds(
        countryObj?.id
      );
      let categoryIds: number[] = [];
      for (const costPage of costPages) {
        if (costPage?.meta_data?.category?.id)
          categoryIds.push(costPage?.meta_data?.category?.id);
      }

      //remove duplicates from array of category ids
      categoryIds = [...new Set(categoryIds)];
      if (categoryIds && categoryIds?.length > 0) {
        let categories = await this.categoryRepo.getCategoriesByCategoryIds(
          categoryIds
        );

        category_ids.forEach((obj) => {
          if (obj) {
            categories = categories.filter((item) => {
              return item.id !== obj;
            });
          }
        });

        categories = categories?.slice(0, 10);
        categories.forEach((category) => {
          result.links[
            `${category?.name} Hospitals in ${countryObj?.name}`
          ] = `/hospitals/${category.slug}/${countryObj?.slug}`;
        });
      }
      return result;
    } catch (err) {
      throw err;
    }
  }

  async getRelatedFaqs(faqs: any) {
    try {
      if (faqs?.faqs) {
        const faqIds = _.map(faqs.faqs, "id");
        const Faqs = await getQueryManager()
          .createQueryBuilder(Faq, "faq")
          .select(["faq.question AS question", "faq.answer AS answer"])
          .where("faq.id IN (:...faqIds)", { faqIds })
          .getRawMany();

        if (Faqs) {
          const mappedFaqs = Faqs.map((faq) => {
            return {
              question: faq.question,
              answer: faq.answer,
            };
          });

          return {
            label: "Related Frequently Asked Questions",
            data: Object.keys(mappedFaqs).length > 0 ? mappedFaqs : [],
          };
        }
      }
      return {
        label: "Related Frequently Asked Questions",
        data: [],
      };
    } catch (error) {
      throw error;
    }
  }

  async getDoctorBio(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_BIO}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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

        doctorObj.specializations =
          await this.doctorRepo.getDoctorSpecializations(doctorObj?.id);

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
        let bio = [];
        const bioAttribute = Modules[doctorObj.bio];

        bio = bioAttribute?.intro
          ? bioAttribute.intro
          : "" +
            (awards_data ? bioAttribute?.awards : "") +
            (education_data ? bioAttribute?.education : "") +
            (facilities_data ? bioAttribute?.facilities : "") +
            (membership_data ? bioAttribute?.memberships : "");

        await redisClient.set(
          `${REDIS_KEYS.DOCTOR_BIO}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
          JSON.stringify(bio),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );
        return bio;
      }
    } catch (error) {
      throw error;
    }
  }

  async stringifyArray(array: any, type: string) {
    try {
      if (!array) {
        return "";
      }

      const arr: any = [];
      let year: string;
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

  async getLeadTemplates(blogBody: string) {
    try {
      const leadTemplateIds: any = blogBody?.match(
        /%##LEAD_FORM=([1-9][0-9]*)##%/g
      );

      let leadTemplateIdArray: any = [];
      if (!leadTemplateIds) return [];
      else {
        leadTemplateIds?.forEach((leadTemplateId) => {
          const id = leadTemplateId?.match(/\d+/g)?.toString();
          leadTemplateIdArray.push(parseInt(id));
        });
        let leadTemplates = await this.leadRepo.getLeadTemplates(
          leadTemplateIdArray
        );
        leadTemplates = leadTemplates?.map((leadTemplate) => {
          return {
            id: leadTemplate?.lead_template_id,
            template_data: leadTemplate?.lead_template_template_data,
          };
        });
        return leadTemplates;
      }
    } catch (err) {
      throw err;
    }
  }

  async convertYearToNumber(year: string) {
    if (year) {
      const base64Year = year?.substring(14);
      const numberYear = Buffer.from(base64Year, "base64").toString("ascii");
      return numberYear;
    } else {
      return "";
    }
  }

  async getRelatedDoctorListing(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_DOCTORS_LISTING}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let related_doctor_listing: any = {
          label: "Related Doctors",
          links: {},
        };
        let service_ids: number[] = [];
        let doctors: any = [];
        for (let i = 0; i < category_ids.length; i++) {
          service_ids = [
            ...service_ids,
            ...(await this.categoryRepo.getCategoryServiceIds(category_ids[i])),
          ];
        }

        //Remove Duplicate service ids
        service_ids = [...new Set(service_ids)];
        let specialization_ids: number[] = [];
        for (let i = 0; i < category_ids.length; i++) {
          specialization_ids = [
            ...specialization_ids,
            ...(await this.categoryRepo.getCategorySpecializationIds(
              category_ids[i]
            )),
          ];
        }

        //Remove Duplicate specialization ids
        specialization_ids = [...new Set(specialization_ids)];

        if (service_ids.length > 0) {
          const serviceCountryPageObj = await getQueryManager()
            .createQueryBuilder(Service, "service")
            .select(["slug.slug AS slug", "service.name AS name"])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
            )
            .where(
              "service.id IN (:...service_ids) AND service.has_country_page = 1 AND service.status_id = 1",
              { service_ids }
            )
            .getRawMany();
          for (let service of serviceCountryPageObj) {
            related_doctor_listing.links[
              `${service.name} Doctors in India`
            ] = `/${service.slug}/india`;
          }
        }
        if (specialization_ids.length > 0) {
          const specializationCountryPageObj = await getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select(["slug.slug AS slug", "specialization.name AS name"])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
            )
            .where(
              "specialization.id IN (:...specialization_ids) AND specialization.has_country_page = 1 AND specialization.status_id = 1",
              {
                specialization_ids,
              }
            )
            .getRawMany();

          for (let specialization of specializationCountryPageObj) {
            related_doctor_listing.links[
              `${specialization.name} Doctors in India`
            ] = `/${specialization.slug}/india`;
          }
        }
        for (let i = 0; i < tags.length; i++) {
          if (tags[i].tag === "Turkey" && specialization_ids.length > 0) {
            const specializations = await getQueryManager()
              .createQueryBuilder(Slug, "slug")
              .select([
                "city.id AS id",
                "city.name AS name",
                "slug.slug AS city_slug",
                "specialization_slug.slug AS specialization_slug",
                "specialization.name AS specialization_name",
              ])
              .where(
                "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
              )
              .leftJoin("slug.city", "city", "slug.sluggable_type = 'City'")
              .innerJoin(
                Slug,
                "specialization_slug",
                "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
                { specialization_ids }
              )
              .leftJoin(
                Specialization,
                "specialization",
                "specialization.id = specialization_slug.sluggable_id"
              )
              .leftJoin(State, "state", "state.country_id = 223")
              // .where("city.name=:name and city.id=:id", {
              //   name: tags[i].tag,
              //   id: tags[i].id,
              // })
              .where(
                "specialization.status_id = 1 AND specialization.has_city_page = 1"
              )
              .limit(4)
              .getRawMany();

            doctors = [...doctors, ...specializations];
          }
          if (tags[i].type === "City" && specialization_ids.length > 0) {
            const specializations = await getQueryManager()
              .createQueryBuilder(Slug, "slug")
              .select([
                "city.id AS id",
                "city.name AS name",
                "slug.slug AS city_slug",
                "specialization_slug.slug AS specialization_slug",
                "specialization.name AS specialization_name",
              ])
              .where(
                "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
              )
              .leftJoin("slug.city", "city", "slug.sluggable_type = 'City'")
              .leftJoin(
                Slug,
                "specialization_slug",
                "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
                { specialization_ids }
              )
              .leftJoin(
                Specialization,
                "specialization",
                "specialization.id = specialization_slug.sluggable_id"
              )

              .where("city.name=:name and city.id=:id", {
                name: tags[i].tag,
                id: tags[i].id,
              })
              .andWhere(
                "specialization.status_id = 1 AND specialization.has_city_page = 1"
              )
              .limit(4)
              .getRawMany();

            doctors = [...doctors, ...specializations];
            if (doctors.length > 10) break;
          } else {
            if (
              tags[i].type === "Specialization" &&
              specialization_ids.length > 0
            ) {
              let specializations = await getQueryManager()
                .createQueryBuilder(Slug, "slug")
                .select([
                  "specialization_slug.slug AS specialization_slug",
                  "specialization.name AS specialization_name",
                ])

                .leftJoin(
                  Slug,
                  "specialization_slug",
                  "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
                  { specialization_ids }
                )
                .leftJoin(
                  Specialization,
                  "specialization",
                  "specialization.id = specialization_slug.sluggable_id"
                )

                .andWhere("specialization.status_id = 1")
                .limit(4)
                .getRawMany();

              doctors = [...doctors, ...specializations];
              if (doctors.length > 10) break;
            }
          }
        }
        doctors = [...new Set(doctors)];
        const doctorsLength = doctors.length > 10 ? 10 : doctors.length;

        for (let i = 0; i < doctorsLength; i++) {
          const doctor = doctors[i];
          if (doctor.city_slug && doctor.service_name) {
            related_doctor_listing.label = `${doctor.service_name} Doctors in ${doctor.name}`;
            related_doctor_listing.links[
              `${doctor?.service_name}`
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

        related_doctor_listing.links = Object.fromEntries(
          Object.entries(related_doctor_listing.links).slice(0, 6)
        );
        await redisClient.set(
          `${REDIS_KEYS.RELATED_DOCTORS_LISTING}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`,
          JSON.stringify(related_doctor_listing),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return related_doctor_listing;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedQuestions(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[],
    categories: { name: string; slug: string; id: number }[]
  ) {
    try {
      let related_questions: {
        label: string;
        hub_page_links: { [key: string]: string };
        hub_page_link: string;
        questions: { body: string; slug: string; url: string } | never[];
      } = {
        label: "Question and Answers",
        hub_page_links: {},
        hub_page_link: "/questions/",
        questions: [],
      };

      const categoryLength = categories.length > 4 ? 4 : categories.length;

      if (categories.length > 0) {
        for (let i = 0; i < categoryLength; i++) {
          related_questions.hub_page_links[
            `${categories[i].name}`
          ] = `/questions/${categories[i].slug}`;
        }
        related_questions.hub_page_link = `/questions/${
          categories[categoryLength - 1]?.slug
        }`;

        let questions = await this.quesAnsRepo.getQuestionsByCategoryIds(
          category_ids,
          5
        );

        /**
         * If number of questions linked with specified category is not equals
         * to required number then we will find questions based on tags next
         */

        if (questions.length < 5 && tags.length > 0) {
          const TagIds: number[] = _.map(tags, "id");
          const TaggedQuestions = await this.quesAnsRepo.getQuestionsByTagIds(
            TagIds,
            5
          );
          questions.push(...TaggedQuestions);
        }

        //@ts-ignore
        related_questions.questions = questions.map((question) => {
          return {
            body: question?.question_body,
            slug: question?.question_slug,
            meta_text:
              question?.patient_age && question.patient_gender
                ? `${question?.patient_gender} | ${question?.patient_age}`
                : null,
            updated_at: this.getLastAnsweredAttribute(
              new Date(question.updated_at)
            ),

            top_answer: {
              body: question?.top_answer[0]?.body,
              author: {
                author_type: question?.top_answer[0]?.author_type,
                full_name: `${question?.top_answer[0]?.title_name} ${question?.top_answer[0]?.first_name} ${question?.top_answer[0]?.last_name}`,
                display_picture: question?.media_name
                  ? {
                      url: getImageUrl(question?.media_name, "display_picture"),
                      alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
                    }
                  : {
                      url: null,
                      alt_text: "Doctor's profile picture",
                    },
              },
              url: `/doctor/${question?.top_answer[0]?.slug}`,
              slug: question?.top_answer[0]?.slug,
            },
          };
        });
      }

      return related_questions;
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedCostPages(
    tags: { tag_id: number; tag: string; type: string; id: number }[],
    category_ids: number[]
  ) {
    try {
      let result;
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        for (let tag of tags) {
          if (tag.tag === "Turkey") {
            if (category_ids.length > 0) {
              let related_cost_pages: {
                label: string;
                links: { [key: string]: string };
              } = {
                label: "Related Treatment Cost",
                links: {},
              };
              let service_ids: number[] = [];
              if (category_ids)
                service_ids = await this.categoryRepo.getCategoryServiceIds(
                  category_ids[0]
                );

              const costPages = await getQueryManager()
                .createQueryBuilder(Cost, "cost")
                .select(["cost_page_id", "avg", "page.url", "service.name"])
                .where("cost.costable_id IN (:...service_ids)", { service_ids })
                .andWhere("costable_type = 'Service'")
                .andWhere("location_type = 'Country' and location_id = 223")
                .innerJoin(Page, "page", "page.id = cost.cost_page_id")
                .innerJoin(Service, "service", "service.id = cost.costable_id")
                .limit(10)
                .getRawMany();

              if (costPages.length > 2) {
                for (let i = 0; i < costPages.length; i++) {
                  related_cost_pages.links[
                    `${costPages[i].service_name} - $${costPages[i].avg}`
                  ] = costPages[i].page_url;
                }
              }
              return related_cost_pages;
            }
          }
        }
        if (category_ids.length > 0) {
          let related_cost_pages: {
            label: string;
            links: { [key: string]: string };
          } = {
            label: "Related Treatment Cost",
            links: {},
          };
          let service_ids: number[] = [];
          if (category_ids)
            service_ids = await this.categoryRepo.getCategoryServiceIds(
              category_ids[0]
            );

          const costPages = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select(["cost_page_id", "avg", "page.url", "service.name"])
            .where("cost.costable_id IN (:...service_ids)", { service_ids })
            .andWhere("costable_type = 'Service'")
            .andWhere("location_type = 'Country' and location_id = 101")
            .innerJoin(Page, "page", "page.id = cost.cost_page_id")
            .innerJoin(Service, "service", "service.id = cost.costable_id", {
              service_ids,
            })
            .limit(10)
            .getRawMany();

          if (costPages.length > 2) {
            for (let i = 0; i < costPages.length; i++) {
              related_cost_pages.links[
                `${costPages[i].service_name} - $${costPages[i].avg}`
              ] = costPages[i].page_url;
            }
          }
          result = related_cost_pages;
        } else {
          result = {
            label: "Related Treatment Cost",
            links: {},
          };
        }
        await redisClient.set(
          `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return result;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedFacilityListing(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[],
    category_obj: { name: string; slug: string; id: number }[]
  ) {
    try {
      let related_facility_listing: any = {
        label: "Relevant Hospitals",
        links: {},
      };
      let facilities: any = [];
      for (let i = 0; i < tags.length; i++) {
        if (tags[i].tag === "Turkey") {
          for (let i = 0; i < category_obj.length; i++) {
            related_facility_listing.links[
              `${category_obj[i].name} Hospitals in Turkey`
            ] = `/hospitals/${category_obj[i].slug}/turkey`;
          }
          return related_facility_listing;
        }
        if (tags[i].type === "City") {
          facilities = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "city.name AS name",
              "slug.slug AS city_slug",
              "category_slug.slug AS category_slug",
              "category.name AS category_name",
            ])
            .where("city.name=:name and city.id=:id", {
              name: tags[i].tag,
              id: tags[i].id,
            })
            .leftJoin("city.slug", "slug", "slug.sluggable_type = 'City'")
            .leftJoin(
              Slug,
              "category_slug",
              "category_slug.sluggable_id IN (:...category_ids) and category_slug.sluggable_type = 'Category'",
              { category_ids }
            )
            .leftJoin("category_slug.category", "category")
            .limit(8)
            .getRawMany();
        }
      }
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
      throw err;
    }
  }

  async getFaq(tag_ids: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.TAG_IDS}#${tag_ids}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const Label = "Frequently Asked Questions";

        let faqs: any = [];
        if (tag_ids.length > 0) {
          faqs = await getQueryManager()
            .createQueryBuilder(Taggable, "taggable")
            .select(["faq.question AS question", "faq.answer AS answer"])
            .where(
              "taggable.tag_id IN (:...tag_ids) and taggable.taggable_type = 'Faq'",
              { tag_ids }
            )
            .innerJoin(Faq, "faq", "faq.id = taggable.taggable_id")
            .limit(8)
            .getRawMany();
        }

        faqs.map((faq) => {
          return {
            question: faq.question,
            answer: faq.answer,
          };
        });
        const result = { label: Label, data: faqs };
        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.TAG_IDS}#${tag_ids}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return result;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getParentChildBlogs(category_ids: number[], id: number) {
    try {
      // TODO (Migrate this code to Repo)
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.PARENT_CHILD_BLOGS}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let resultedBlogs: any = [
          {
            label: "",
            description: "",
            url: "",
            banner: "",
            slug: "",
          },
        ];

        let blogs: any = [];
        let limit = 8;
        let parentBlog = await getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id AS id",
            "blog.title AS title",
            "blog.description AS description",
            "slug.slug AS slug",
            "media.name AS banner",
          ])
          .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
          .leftJoin(
            "blog.media",
            "media",
            "media.entity_type = 'Blog' and media.purpose = 'blog_banner'"
          )
          .where("blog.parent_id=:id", { id })
          .limit(limit)
          .getRawMany();

        if (parentBlog.length < limit && category_ids.length > 0) {
          let childBlog = await getQueryManager()
            .createQueryBuilder(Categorizable, "categorizable")
            .select([
              "blog.id AS id",
              "categorizable.category_id AS category_ids",
              "categorizable.id AS cat_id",
              "blog.title AS title",
              "blog.description AS description",
              "slug.slug AS slug",
              "media.name AS banner",
            ])
            .innerJoin(Blog, "blog", "blog.id = categorizable.categorizable_id")
            .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
            .leftJoin(
              "blog.media",
              "media",
              "media.entity_type = 'Blog' and media.purpose = 'blog_banner'"
            )
            .where(
              "categorizable.category_id IN (:...id) and categorizable.categorizable_type='Blog'",
              { id: category_ids }
            )
            .andWhere("blog.parent_id IS null and blog.status_id = 1")
            .limit(limit)
            .getRawMany();
          blogs = [...blogs, ...childBlog];
        }

        if (parentBlog.length > 0) blogs = [...blogs, ...parentBlog];
        blogs = blogs.slice(0, limit);
        for (let i = 0; i < blogs.length; i++) {
          resultedBlogs[i] = {
            label: blogs[i].title,
            description: blogs[i].description,
            url: `/blog/${blogs[i].slug}`,
            banner: {
              url: blogs[i]?.banner ? getImageUrl(blogs[i].banner) : null,
              alt_text: "Blog Banner Image",
            },
            slug: blogs[i].slug,
          };
        }
        await redisClient.set(
          `${REDIS_KEYS.PARENT_CHILD_BLOGS}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`,
          JSON.stringify(resultedBlogs),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return resultedBlogs;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getLeadFormSource(category_ids: number[], title: string) {
    try {
      if (category_ids.length > 0) {
        let lead_form_source: any = {
          source: title,
          service: null,
          specialization: {
            id: null,
            name: "",
          },
        };

        const specializations =
          await this.categoryRepo.getCategorySpecializationIds(category_ids[0]);

        if (specializations.length > 0) {
          lead_form_source.specialization.id = specializations[0];
          const spec_name = await getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select(["specialization.name AS name"])
            .where("specialization.id=:id", {
              id: specializations[0],
            })
            .getRawOne();

          lead_form_source.specialization.name = `${spec_name.name}`;
        }

        return lead_form_source;
      } else {
        return {
          source: title,
          service: null,
          specialization: null,
        };
      }
    } catch (err: any) {
      throw err;
    }
  }

  getLastAnsweredAttribute(updated_at: Date) {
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

      if (updated_at?.getDate() === 1)
        return `${updated_at?.getDate()}st ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else if (updated_at?.getDate() === 2)
        return `${updated_at?.getDate()}nd ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else if (updated_at?.getDate() === 3)
        return `${updated_at?.getDate()}rd ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else
        return `${updated_at?.getDate()}th ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
    } catch (error) {
      throw error;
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

      if (updated_at?.valueOf() > created_at?.valueOf()) {
        if (updated_at?.getDate() === 1)
          return `Updated on ${updated_at?.getDate()}st, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
        else if (updated_at?.getDate() === 2)
          return `Updated on ${updated_at?.getDate()}nd, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
        else if (updated_at?.getDate() === 3)
          return `Updated on ${updated_at?.getDate()}rd, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
        else
          return `Updated on ${updated_at?.getDate()}th, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
      } else {
        if (created_at?.getDate() === 1)
          return `Created on ${created_at?.getDate()}st, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
        else if (created_at?.getDate() === 2)
          return `Created on ${created_at?.getDate()}nd, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
        else if (created_at?.getDate() === 3)
          return `Created on ${created_at?.getDate()}rd, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
        else
          return `Created on ${created_at?.getDate()}th, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
      }
    } catch (error) {
      throw error;
    }
  }
}

export default BlogService;
