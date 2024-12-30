import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import {
  Answer,
  Category,
  Doctor,
  Question,
  QuestionCategory,
  Slug,
  Tag,
  Taggable,
} from "../entity";
import { AnswerReactions } from "../entity/answerReaction.entity";
import { QuestionTranslation } from "../entity/questionPageTranslation.entity";
import { QuestionReactions } from "../entity/questionReaction.entity";
import { User } from "../entity/user.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import { redisClient } from "../loaders/redis";
import { GetSlugEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { generateAnswer } from "../utils/scripts/generateAnswer";
class QuestionAnswerRepository {
  protected specRepo = container.cradle.specializationRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected utilityService = container.cradle.utilityService;

  async submitQuestion(body: Question & User & { question_id: number }) {
    try {
      if (body?.question_id) {
        let userId = 0;
        if (body?.phone || body?.email) {
          let user = await getQueryManager().find(User, {
            where: [{ phone: body?.phone }, { email: body?.email }],
          });

          userId = user[0]?.id;
          if (!user || user.length === 0) {
            const newUser = await getQueryManager()
              .createQueryBuilder()
              .insert()
              .into(User)
              .values({
                email: body?.email,
                country_id: body?.country_id,
                phone: body?.phone,
                created_at: new Date(),
                updated_at: new Date(),
              })
              .updateEntity(false)
              .execute();

            userId = newUser?.raw?.insertId;
          }
          const question = await getQueryManager()
            .createQueryBuilder()
            .update(Question)
            .set({
              author_id: userId,
              author_type: "User",
              updated_at: new Date(),
            })
            .where("id = :questionId", { questionId: body?.question_id })
            .execute();
          return question?.raw?.insertId;
        }
      } else {
        // If no question id is present then create a new question and add author id as guest user id

        const ifAlreadyExisting = await getQueryManager()
          .createQueryBuilder(Question, "question")
          .where(
            "question.patient_age = :patientAge AND question.patient_gender = :patientGender AND question.body = :body",
            {
              patientAge: body.patient_age,
              patientGender: body.patient_gender,
              body: body.body,
            }
          )
          .getRawOne();

        if (!ifAlreadyExisting) {
          const question = await getQueryManager()
            .createQueryBuilder()
            .insert()
            .into(Question)
            .values({
              body: body?.body,
              patient_age: body?.patient_age,
              patient_gender: body?.patient_gender,
              source_url: body?.source_url,
              author_id: 3646,
              author_type: "User",
              anonymity: 1,
              status_id: 3,
              created_at: new Date(),
              updated_at: new Date(),
            })
            .updateEntity(false)
            .execute();
          generateAnswer({
            id: question.raw.insertId,
            body: body.body,
          });
          return question?.raw?.insertId;
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCategoryRelatedQuestions(
    catId: number | undefined,
    questionId: number
  ): Promise<
    {
      id: number;
      title: string;
      body: string;
      patient_age: number;
      patient_gender: string;
      slug: string;
      first_name: string;
      updated_at: string;
      last_name: string;
      docSlug: string;
      title_name: string;
      answer_body: string;
      answer_author_type: string;
      answer_author_id: number;
      media_name: string;
    }[]
  > {
    try {
      let result: {
        id: number;
        title: string;
        body: string;
        patient_age: number;
        patient_gender: string;
        slug: string;
        first_name: string;
        updated_at: string;
        last_name: string;
        docSlug: string;
        title_name: string;
        answer_body: string;
        answer_author_type: string;
        answer_author_id: number;
        media_name: string;
      }[] = [];

      if (catId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${catId}#${ASSISTED_KEYS.QUESTION_ID}#${questionId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoryRelatedQuestions.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoryRelatedQuestions.name);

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
              "answer.updated_at AS updated_at",
              "doctor.last_name AS last_name",
              "docSlug.slug AS docSlug",
              "doctor.title_name AS title_name",
              "answer.body AS answer_body",
              "answer.author_type AS answer_author_type",
              "answer.author_id AS answer_author_id",
              "media.name AS media_name",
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
            .orderBy(
              "CONV(SUBSTRING(MD5(CONCAT(question.id, :questionId)), 1, 16), 16, 10)",
              "ASC"
            ) // Consistent pseudo-random order
            .setParameter("questionId", questionId);

          if (catId) {
            questionQuery = questionQuery.innerJoin(
              QuestionCategory,
              "questionCategory",
              "questionCategory.category_id = :catId AND questionCategory.question_id = question.id",
              { catId }
            );
          }

          let questions = await questionQuery.getRawMany();

          if (questions?.length > 0) result = questions;

          await redisClient.set(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${catId}#${ASSISTED_KEYS.QUESTION_ID}#${questionId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async searchQuestions(keyword: string) {
    try {
      const questions = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.body AS body",
          "slug.slug AS slug",
        ])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
        )
        .where("question.body LIKE :keyword", { keyword: `%${keyword}%` })
        .andWhere("question.status_id = 1")
        .orderBy("question.updated_at", "DESC")
        .limit(10)
        .getRawMany();

      return questions;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async questionListing(
    pageOptionsDto: PageOptionsDto,
    categoryObj?: GetSlugEntity,
    limit?: number
  ) {
    try {
      let key: string = "";
      if (categoryObj && categoryObj?.sluggable_id) {
        key = `${REDIS_KEYS.QUESTION_LISTING}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryObj?.sluggable_id}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`;
      } else {
        key = `${REDIS_KEYS.QUESTION_LISTING}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`;
      }
      if (limit) {
        key = `${key}:${ASSISTED_KEYS.LIMIT}#${limit}`;
      }
      const cacheResults = await redisClient.get(key);
      if (cacheResults) {
        logCacheHit(ENTITY.QA, this.questionListing.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.QA, this.questionListing.name);
        const Questions = getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS body",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "answer.updated_at AS updated_at",
            "slug.slug AS slug",
            "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', categorySlug.slug)) AS category",
            "question.anonymity AS anonymity",
            "answer.body AS answer_body",
            "answer.author_type AS author_type",
            "answer.author_id AS author_id",
            "answer.upvotes AS upvotes",
            "answer.downvotes AS downvotes",
            "JSON_ARRAYAGG(JSON_OBJECT('answer_body', answer.body, 'author_id', answer.author_id, 'author_type', answer.author_type, 'updated_at', answer.updated_at)) AS answers",
          ])
          .addSelect(
            "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.status_id = 1)",
            "answers_count"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
          )
          .leftJoin(
            Answer,
            "answer",
            "question.id = answer.question_id AND answer.status_id = 1"
          )
          .leftJoin(
            QuestionCategory,
            "quesCategory",
            "quesCategory.question_id = question.id"
          )
          .leftJoin(
            Category,
            "category",
            "category.id = quesCategory.category_id"
          )
          .leftJoin(
            Slug,
            "categorySlug",
            "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
          )
          .where("question.status_id = 1 AND answer.status_id = 1");
        if (categoryObj) {
          Questions.andWhere("quesCategory.category_id = :categoryId", {
            categoryId: categoryObj?.sluggable_id,
          });
        }

        const resultedQuestions = await Questions.offset(pageOptionsDto?.skip)
          .orderBy("answer.updated_at", "DESC")
          .groupBy("question.id")
          .limit(limit || pageOptionsDto?.perPage)
          .getRawMany();

        resultedQuestions.forEach((question) =>
          this.utilityService.parseJSONFields(question)
        );

        const total = await Questions.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        await redisClient.set(
          key,
          JSON.stringify(new PageDto(resultedQuestions, pageMetaDto)),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return new PageDto(resultedQuestions, pageMetaDto);
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAllQuestionsLength() {
    try {
      const Questions = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select(["COUNT(*)"])
        .where("question.status_id = 1")
        .groupBy("question.id")
        .getRawMany();
      return Questions.length;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getQuestionsForDoctor(filteringObj: any) {
    try {
      const Questions = getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
          "answer.updated_at AS updated_at",
          "slug.slug AS slug",
          "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', categorySlug.slug)) AS category",
          "question.anonymity AS anonymity",
          "answer.id AS answer_id",
          "answer.body AS answer_body",
          "answer.author_type AS author_type",
          "answer.author_id AS author_id",
          "answer.upvotes AS upvotes",
          "answer.downvotes AS downvotes",
          "JSON_ARRAYAGG(JSON_OBJECT('answer_body', answer.body, 'author_id', answer.author_id, 'author_type', answer.author_type, 'updated_at', answer.updated_at)) AS answers",
          "question.created_at AS created_at",
        ])
        .addSelect(
          "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id)",
          "answers_count"
        )
        .leftJoin(
          Slug,
          "slug",
          "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
        )
        .leftJoin(
          Answer,
          "answer",
          "question.id = answer.question_id AND answer.status_id = 1"
        )
        .leftJoin(
          QuestionCategory,
          "quesCategory",
          "quesCategory.question_id = question.id"
        )
        .leftJoin(
          Category,
          "category",
          "category.id = quesCategory.category_id"
        )
        .leftJoin(
          Slug,
          "categorySlug",
          "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
        );

      if (filteringObj.categoryIds) {
        const categoryIds = filteringObj.categoryIds.map((id) =>
          parseInt(id as string, 10)
        );
        Questions.andWhere("quesCategory.category_id IN (:categoryIds)", {
          categoryIds,
        });
      }

      if (filteringObj.doctorId) {
        Questions.andWhere(
          "answer.author_id <> :doctorId AND answer.author_type='Doctor'",
          {
            doctorId: parseInt(filteringObj.doctorId as string, 10),
          }
        ).limit(10);
      } else {
        Questions.andWhere("answer.status_id IS NULL").limit(15);
      }

      const resultedQuestions = await Questions.orderBy(
        "question.created_at",
        "DESC"
      )
        .groupBy("question.id")
        .getRawMany();

      resultedQuestions.forEach((question) =>
        this.utilityService.parseJSONFields(question)
      );
      return resultedQuestions;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSavedQuestions(filteringObj: any) {
    try {
      const Questions = getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
          "answer.updated_at AS updated_at",
          "slug.slug AS slug",
          "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', categorySlug.slug)) AS category",
          "question.anonymity AS anonymity",
          "answer.id AS answer_id",
          "answer.body AS answer_body",
          "answer.author_type AS author_type",
          "answer.author_id AS author_id",
          "answer.upvotes AS upvotes",
          "answer.downvotes AS downvotes",
          "JSON_ARRAYAGG(JSON_OBJECT('answer_body', answer.body, 'author_id', answer.author_id, 'author_type', answer.author_type, 'updated_at', answer.updated_at)) AS answers",
          "question.created_at AS created_at",
        ])
        .addSelect(
          "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id)",
          "answers_count"
        )
        .leftJoin(
          Slug,
          "slug",
          "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
        )
        .leftJoin(Answer, "answer", "question.id = answer.question_id ")
        .leftJoin(
          QuestionCategory,
          "quesCategory",
          "quesCategory.question_id = question.id"
        )
        .leftJoin(
          Category,
          "category",
          "category.id = quesCategory.category_id"
        )
        .leftJoin(
          Slug,
          "categorySlug",
          "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
        );

      if (filteringObj.questionIds) {
        Questions.andWhere("question.id IN (:questionIds)", {
          questionIds: filteringObj.questionIds,
        });
      }

      if (filteringObj.authorId) {
        Questions.andWhere(
          "answer.author_id = :doctorId AND answer.author_type='Doctor'",
          {
            doctorId: parseInt(filteringObj.authorId as string, 10),
          }
        );
      }

      const resultedQuestions = await Questions.orderBy(
        "question.created_at",
        "DESC"
      )
        .groupBy("question.id")
        .getRawMany();

      resultedQuestions.forEach((question) =>
        this.utilityService.parseJSONFields(question)
      );
      return resultedQuestions;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getRelatedQuestions(categoryIds: number[]) {
    try {
      if (categoryIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.getRelatedQuestions.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.getRelatedQuestions.name);
          const Questions = await getQueryManager()
            .createQueryBuilder(Question, "question")
            .select([
              "question.id AS id",
              "question.title AS title",
              "question.body AS question_body",
              "question_slug.slug AS question_slug",
              "question.patient_age AS patient_age",
              "question.patient_gender AS patient_gender",
              "question.author_id",
              "question.author_type",
              "question.created_at",
              "answer.updated_at AS updated_at",
              "answer.created_at AS created_at",
              "JSON_ARRAYAGG(JSON_OBJECT('body', answer.body, 'author_type', answer.author_type, 'first_name', doctor.first_name, 'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name))as top_answer",
              "qcategory.category_id",
              "media.name AS media_name",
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
              "doctor.media",
              "media",
              "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            )
            .leftJoin("doctor.slug", "slug", "slug.sluggable_type = 'Doctor'")
            .leftJoin(
              "question.slug",
              "question_slug",
              "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
            )
            .innerJoin(
              "question.questionCategory",
              "qcategory",
              "qcategory.category_id IN (:...categoryIds)",
              { categoryIds }
            )
            .innerJoin("qcategory.category", "category")
            .orderBy("question.created_at", "DESC")
            .where("question.status_id = 1 and answer.status_id = 1")
            .limit(5)
            .execute();

          Questions.forEach((question) =>
            this.utilityService.parseJSONFields(question)
          );

          await redisClient.set(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
            JSON.stringify(Questions),
            {
              EX: EXPIRY.TWO_DAYS,
            }
          );
          return Questions;
        }
      }
      return [];
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getQuestionsByCategoryIds(
    categoryIds: number[],
    questionCount: number
  ) {
    try {
      if (categoryIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.getQuestionsByCategoryIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.getQuestionsByCategoryIds.name);
          const Questions = await getQueryManager()
            .createQueryBuilder(Question, "question")
            .select([
              "question.id AS id",
              "question.title AS title",
              "question.body AS question_body",
              "question_slug.slug AS question_slug",
              "question.patient_age AS patient_age",
              "question.patient_gender AS patient_gender",
              "question.author_id",
              "question.author_type",
              "question.created_at",
              "answer.updated_at AS updated_at",
              "answer.created_at AS created_at",
              "JSON_ARRAYAGG(JSON_OBJECT('author_id', answer.author_id, 'body', answer.body, 'author_type', answer.author_type, 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'slug', slug.slug, 'title_name', doctor.title_name)) AS top_answer",
              "media.name AS media_name",
            ])
            .innerJoin(
              "question.answers",
              "answer",
              "answer.question_id = question.id"
            )
            .innerJoin("answer.doctor", "doctor")
            .leftJoin(
              "doctor.media",
              "media",
              "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            )
            .innerJoin("doctor.slug", "slug", "slug.sluggable_type = 'Doctor'")
            .innerJoin(
              "question.slug",
              "question_slug",
              "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
            )
            .innerJoin(
              "question.questionCategory",
              "qcategory",
              "qcategory.category_id IN (:...categoryIds)",
              { categoryIds }
            )
            .where(
              "question.status_id = 1 AND answer.status_id = 1 AND answer.author_type = 'Doctor'"
            )
            .groupBy("question.id")
            .orderBy("answer.created_at", "DESC")
            .limit(questionCount)
            .getRawMany();

          Questions.forEach((question) =>
            this.utilityService.parseJSONFields(question)
          );

          await redisClient.set(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
            JSON.stringify(Questions),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return Questions;
        }
      }
      return [];
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getQuestionsByTagIds(tagIds: number[], questionCount: number) {
    try {
      if (tagIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.TAG_IDS}#${tagIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.getQuestionsByTagIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.getQuestionsByTagIds.name);
          const Questions = await getQueryManager()
            .createQueryBuilder(Question, "question")
            .select([
              "question.id AS id",
              "question.title AS title",
              "question.body AS question_body",
              "question_slug.slug AS question_slug",
              "question.patient_age AS patient_age",
              "question.patient_gender AS patient_gender",
              "question.author_id",
              "question.author_type",
              "question.created_at",
              "answer.updated_at AS updated_at",
              "answer.created_at AS created_at",
              "JSON_ARRAYAGG(JSON_OBJECT('body', answer.body, 'author_type', answer.author_type, 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'slug', slug.slug, 'title_name', doctor.title_name)) AS top_answer",
              "media.name AS media_name",
            ])
            .innerJoin(
              "question.answers",
              "answer",
              "answer.question_id = question.id"
            )
            .innerJoin("answer.doctor", "doctor")
            .leftJoin(
              "doctor.media",
              "media",
              "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            )
            .innerJoin("doctor.slug", "slug", "slug.sluggable_type = 'Doctor'")
            .innerJoin(
              "question.slug",
              "question_slug",
              "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
            )
            .innerJoin(
              Tag,
              "tag",
              "tag.owner_type = 'City' and tag.id in (:...tag_ids)",
              {
                tag_ids: tagIds,
              }
            )
            .where("question.status_id = 1 AND answer.status_id = 1")
            .groupBy("question.id")
            .orderBy("answer.created_at", "DESC")
            .limit(questionCount)
            .getRawMany();

          Questions.forEach((question) =>
            this.utilityService.parseJSONFields(question)
          );

          await redisClient.set(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.TAG_IDS}#${tagIds}`,
            JSON.stringify(Questions),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return Questions;
        }
      }
      return [];
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getUpvoteCount(answerId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Answer, "answer")
        .select([
          "answer.upvotes AS upvote_count",
          "answer.downvotes AS downvote_count",
        ])
        .where("answer.id = :answerId", { answerId })
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAnswersOfQuestion(
    questionId: number,
    pageOptionsDto: PageOptionsDto,
    is_new: any
  ) {
    try {
      const redisKey = `${REDIS_KEYS.ANSWERS_LIST}:${ASSISTED_KEYS.QUESTION_ID}#${questionId}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`;
      if (is_new == 1) {
        redisClient.del(redisKey);
      }
      const cacheResults = await redisClient.get(redisKey);
      if (cacheResults) {
        logCacheHit(ENTITY.QA, this.getAnswersOfQuestion.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.QA, this.getAnswersOfQuestion.name);
        const answers = getQueryManager()
          .createQueryBuilder(Answer, "answer")
          .select([
            "answer.id AS id",
            "answer.body AS body",
            "answer.author_id AS author_id",
            "answer.author_type AS author_type",
            "answer.updated_at AS updated_at",
          ])
          .where("answer.question_id = :questionId", { questionId })
          .andWhere("answer.status_id = 1");

        let result = await answers
          .orderBy("answer.updated_at", "DESC")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .getRawMany();

        const total = await answers.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });

        await redisClient.set(
          `${REDIS_KEYS.ANSWERS_LIST}:${ASSISTED_KEYS.QUESTION_ID}#${questionId}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`,
          JSON.stringify(new PageDto(result, pageMetaDto)),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return new PageDto(result, pageMetaDto);
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async questionPage(sluggable: GetSlugEntity) {
    try {
      let result = null;
      if (sluggable?.sluggable_id) {
        const redisKey = `${REDIS_KEYS.QUESTION_PAGE}:${ASSISTED_KEYS.QUESTION_ID}#${sluggable.sluggable_id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.questionPage.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.questionPage.name);

          const question = await getQueryManager()
            .createQueryBuilder(Question, "question")
            .select([
              "question.id AS id",
              "question.title AS title",
              "question.body AS body",
              "question.anonymity AS anonymity",
              "question.status_id AS status_id",
              "question.created_at AS created_at",
              "question.updated_at AS updated_at",
              "question.source_url AS source_url",
              "question.author_id AS author_id",
              "question.author_type AS author_type",
              "slug.slug AS slug",
              "question.patient_age AS patient_age",
              "question.patient_gender AS patient_gender",
              "publishedLog.published_on AS published_on",
              "JSON_ARRAYAGG(JSON_OBJECT('id', category.id, 'name', category.name, 'slug', categorySlug.slug)) AS category",
              "JSON_ARRAYAGG(JSON_OBJECT('id', answer.id, 'body', answer.body)) AS answers",
              "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
            ])
            .addSelect(
              "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.status_id = 1)",
              "answers_count"
            )
            .innerJoin(Slug, "slug", "slug.slug = :slug", {
              slug: sluggable?.slug,
            })
            .leftJoin(Answer, "answer", "answer.question_id = question.id")
            .leftJoin(
              QuestionCategory,
              "quesCategory",
              "quesCategory.question_id = question.id"
            )
            .leftJoin(
              Category,
              "category",
              "category.id = quesCategory.category_id"
            )
            .leftJoin(
              Slug,
              "categorySlug",
              "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
            )
            .leftJoin(
              Taggable,
              "taggable",
              "taggable.taggable_id = question.id AND taggable.taggable_type='Question'"
            )
            .leftJoin("taggable.tag", "tag")
            .leftJoin(
              "question.publishedLog",
              "publishedLog",
              "publishedLog.entity_id = question.id AND publishedLog.entity_type = 'Question'"
            )
            .where("question.id = :questionId", {
              questionId: sluggable.sluggable_id,
            })
            .andWhere("question.status_id = 1")
            .groupBy("question.id")
            .getRawOne();

          this.utilityService.parseJSONFields(question);

          if (question) {
            result = question;

            await redisClient.set(redisKey, JSON.stringify(question), {
              EX: EXPIRY.SEVEN_DAYS,
            });
          }
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getRelevantLinks(categoryId?: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELEVANT_LINKS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.QA, this.getRelevantLinks.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.QA, this.getRelevantLinks.name);
        let categories: {
          name: string;
          slug: string;
          questions_count: number;
        }[];
        if (categoryId) {
          categories = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select(["category.name AS name", "categorySlug.slug AS slug"])
            .addSelect(
              "(select Count(DISTINCT(question.id)) from question_category questionCat INNER JOIN questions question ON question.id = questionCat.question_id where questionCat.category_id = category.id AND question.status_id = 1)",
              "questions_count"
            )
            .innerJoin(
              Slug,
              "categorySlug",
              "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
            )
            .where("category.parent_id = :categoryId", { categoryId })
            .getRawMany();
        } else {
          categories = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select(["category.name AS name", "categorySlug.slug AS slug"])
            .addSelect(
              "(select Count(DISTINCT(question.id)) from question_category question where question.category_id = category.id)",
              "questions_count"
            )
            .innerJoin(
              Slug,
              "categorySlug",
              "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
            )
            .where("category.parent_id IS NULL")
            .getRawMany();
        }
        const links: any = {};

        categories.forEach((category) => {
          if (category.questions_count >= 3)
            links[category.name] = `/questions/${category.slug}`;
        });
        await redisClient.set(
          `${REDIS_KEYS.RELEVANT_LINKS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
          JSON.stringify(links),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return links;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getQuestionsBySpecializationId(specId: number) {
    try {
      let result: { question: string; answer: string }[] = [];

      if (specId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.getQuestionsBySpecializationId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.getQuestionsBySpecializationId.name);

          // const categories =
          //   this.specRepo.getSpecializationOnlyParentCategories(specId);

          // let questions = await this.categoryRepo.getCategoryRelatedQuestions(
          //   categories?.[0]?.id
          // );
        }
      }

      return result;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getTranslatedQNAById(
    questionId: number | undefined,
    lang_code: string
  ): Promise<QuestionTranslation | null> {
    try {
      let result: QuestionTranslation | null = null;

      if (questionId && lang_code) {
        const redisKey = `${REDIS_KEYS.TRANSLATED_QUESTION_ANSWER}:${ASSISTED_KEYS.QUESTION_ID}#${questionId}:${ASSISTED_KEYS.LANG_CODE}#${lang_code}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.getTranslatedQNAById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.getTranslatedQNAById.name);
          const translatedQnA = await freegetQueryManager()
            .createQueryBuilder(QuestionTranslation, "questionTranslation")
            .select([
              "questionTranslation.id AS id",
              "questionTranslation.translation AS translation",
            ])
            .where(
              "questionTranslation.translatable_type = 'QA' AND questionTranslation.translatable_id = :questionId",
              { questionId }
            )
            .andWhere("questionTranslation.language_code = :langCode", {
              langCode: lang_code,
            })
            .getRawOne();

          this.utilityService.parseJSONFields(translatedQnA);

          if (translatedQnA?.id) {
            result = translatedQnA;
            await redisClient.set(redisKey, JSON.stringify(translatedQnA), {
              EX: EXPIRY.ONE_DAY,
            });
          }
        }
      }
      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async isAnswerUpvoted(answerId: number, doctorId: number) {
    try {
      const result = await getQueryManager()
        .createQueryBuilder(AnswerReactions, "answerReaction")
        .where(
          "answer_id = :answerId AND user_id = :doctorId AND user_type = 'Doctor'",
          { answerId, doctorId }
        )
        .getRawOne();
      if (result) {
        return true;
      } else {
        return false;
      }
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async isQuestionBookmarked(questionId: number, doctorId: number) {
    try {
      console.log(questionId, doctorId);
      const result = await getQueryManager()
        .createQueryBuilder(QuestionReactions, "questionReaction")
        .where(
          "question_id = :questionId AND user_id = :doctorId AND user_type = 'Doctor'",
          { questionId, doctorId }
        )
        .getRawOne();
      if (result) {
        return true;
      } else {
        return false;
      }
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getAllQuestions() {
    try {
      return await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
        ])
        .where("question.status_id = 1")
        .getRawMany();
    } catch (err: any) {
      throw handleDbException(err);
    }
  }
}

export default QuestionAnswerRepository;
