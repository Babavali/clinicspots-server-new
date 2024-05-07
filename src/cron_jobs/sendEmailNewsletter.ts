import { getQueryManager } from "../core/dataLayes/manager";
import {
  Blog,
  Categorizable,
  Category,
  Question,
  QuestionCategory,
} from "../entity";
import moment from "moment";
import { User } from "../entity/user.entity";
import { container } from "../loaders/container";

export async function sendEmailNewsletter() {
  try {
    const costRepo = container.cradle.costRepository;
    const categoryRepository = container.cradle.categoryRepo;

    const users = await getQueryManager()
      .createQueryBuilder(User, "user")
      .select(["user.id AS id"])
      .where("user.last_email_sent_at >= :startDate", {
        startDate: moment()
          .subtract(15, "day")
          .endOf("day")
          .format("YYYY-MM-DD HH:mm:ss"),
      })
      .orWhere("user.last_email_sent_at IS NULL")
      .andWhere("user.id = 30494")
      .getRawMany();

    users.forEach(async (user) => {
      const questions = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS question_id",
          "question.body AS body",
          "category.id AS category_id",
          "category.name AS category_name",
        ])
        .innerJoin(
          QuestionCategory,
          "questionCategory",
          "questionCategory.question_id = question.id"
        )
        .leftJoin(
          Category,
          "category",
          "category.id = questionCategory.category_id"
        )
        .where("question.author_id = :id", { id: user.id })
        .getRawMany();
      const categoryIds = questions.map((question) => {
        return question.category_id;
      });
      if (questions.length > 0) {
        const relatedBlogs = await getQueryManager()
          .createQueryBuilder(Categorizable, "categorizable")
          .select([
            "blog.id AS id",
            "categorizable.category_id AS category_ids",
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
            "categorizable.category_id IN (:...categoryIds) and categorizable.categorizable_type = 'Blog'",
            { categoryIds }
          )
          .andWhere("blog.parent_id IS NULL and blog.status_id = 1")
          .andWhere("blog.created_at >= :time", {
            time: moment()
              .subtract(15, "day")
              .endOf("day")
              .format("YYYY-MM-DD HH:mm:ss"),
          })
          .limit(10)
          .orderBy("blog.created_at", "ASC")
          .getRawMany();

        const generalBlogs = await getQueryManager()
          .createQueryBuilder(Categorizable, "categorizable")
          .select([
            "blog.id AS id",
            "categorizable.category_id AS category_ids",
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
            "categorizable.category_id NOT IN (:...categoryIds) and categorizable.categorizable_type = 'Blog'",
            { categoryIds }
          )
          .andWhere("blog.parent_id IS NULL and blog.status_id = 1")
          .andWhere("blog.created_at >= :time", {
            time: moment()
              .subtract(15, "day")
              .endOf("day")
              .format("YYYY-MM-DD HH:mm:ss"),
          })
          .limit(10)
          .orderBy("blog.created_at", "ASC")
          .getRawMany();
        const serviceIds = await categoryRepository.getServiceIdsByCategoryIds(
          categoryIds
        );

        const relatedCostPages = await costRepo.getCostFromServiceIds(
          serviceIds
        );
        // try {
        //   const isoString = sortedAnswers
        //     ? sortedAnswers[0]?.created_at.toISOString().substring(0, 19)
        //     : new Date(Date.now()).toISOString().substring(0, 19);

        //   const date = new Date(isoString);

        //   const options = {
        //     year: "numeric",
        //     month: "long",
        //     day: "numeric",
        //   };
        //   //@ts-ignore
        //   const formattedDate = date.toLocaleString("en-US", options);

        //   const payload = {
        //     email: user?.email,
        //     title: question?.title,
        //     question_body: question?.body,
        //     doctor_name:
        //       question?.answers[0]?.doctor?.full_name || "Clinicspots Team",
        //     answer_date: formattedDate,
        //     answer: sortedAnswers
        //       ? sortedAnswers[0]?.body?.replace(/<[^>]*>/g, "")
        //       : "",
        //     answer_slug: `question/${questionSlug}`,
        //   };

        //   await this.utilityService.sendEmail(payload);

        //! Once the email is sent, modify the user row to save current timestamp
        // } catch (err: any) {
        //   logger.warn(err);
        // }
        console.log(user, relatedBlogs, generalBlogs, relatedCostPages);
      }
    });

    // sendMail();
  } catch (error) {
    console.log("Error fetching or processing data:", error);
  }
}
