import { container } from "../loaders/container";
import _ from "lodash";
import { getImageUrl } from "./image.service";
import { getCanonicalUrl } from "../utils/canonical.util";

export default class HomeService {
  protected homeRepository = container.cradle.homeRepository;
  protected doctorRepo = container.cradle.doctorRepo;
  protected blogRepo = container.cradle.blogRepo;
  protected utilityRepo = container.cradle.utilityRepository;
  async homePage(xPublicUrl: string, deviceType: string) {
    try {
      const questionAnswers = await this.homeRepository.homePage();
      let blogs = await this.blogRepo.blogRss();

      blogs = await Promise.all(
        blogs.map(async (blog) => {
          const banner_name = (
            await this.utilityRepo.getMediaByEntity(
              blog.id,
              "Blog",
              "blog_banner"
            )
          )?.media;

          blog.banner = {
            url: banner_name ? getImageUrl(banner_name) : null,
            alt_text: `Blog Banner Image`,
          };

          return blog;
        })
      );

      if (!questionAnswers) {
        return [];
      }
      const questionsData: any = await Promise.all(
        questionAnswers.map(async (question) => {
          const author =
            (await this.doctorRepo.getDoctorById(
              question.latest_answer.author_id
            )) || null;

          const doctorSpecializations =
            await this.doctorRepo.getDoctorSpecializations(author?.id);

          const specializations = doctorSpecializations?.map(
            (specialization) => {
              return specialization?.name;
            }
          );

          return {
            id: question.id,
            title: question.title,
            body: question.body,
            created_at: question.created_at,
            slug: question.slug,
            url: `/question/${question.slug}`,
            answer: {
              body: question.latest_answer.body,
              author: {
                full_name:
                  question.author_type === "Doctor"
                    ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                    : `${author?.first_name} ${author?.last_name}`,
                slug: (author?.status_id && author?.slug) || null,
                url:
                  author?.status_id && author?.slug
                    ? `/doctor/${author?.slug}`
                    : null,
                display_picture: author?.media
                  ? {
                      url: getImageUrl(
                        author?.media,
                        "doctor_profile",
                        deviceType
                      ),
                      alt_text: `${author?.title_name} ${author?.first_name} ${author?.last_name}'s profile picture`,
                    }
                  : {
                      url: null,
                      alt_text: `${author?.first_name} ${author?.last_name}'s profile picture`,
                    },
                specializations: specializations || null,
              },
            },
          };
        })
      );
      return {
        title:
          "Find Top Doctors and Hospitals and Book Appointment with ClinicSpots",
        description:
          "Discover top doctors and hospitals near you. Book appointments with reliable specialists for personalized healthcare solutions at ClinicSpots.",
        canonical_url: getCanonicalUrl(xPublicUrl),
        recent_questions: questionsData,
        lead_form_source: {
          source: "home-page",
          service_id: null,
          specialization_id: null,
          category_id: null,
        },
        blogs,
      };
    } catch (error: any) {
      throw error;
    }
  }
}
