import { getQueryManager } from "../core/dataLayes/manager";
import { Faq, Tag, Taggable } from "../entity";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "./enums/entity.enum";
import { EXPIRY } from "./enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "./enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "./logging.util";

export function getLastEditAttribute(date: Date) {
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

    if (date?.getDate() === 1)
      return `${date?.getDate()}st ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
    else if (date?.getDate() === 2)
      return `${date?.getDate()}nd ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
    else if (date?.getDate() === 3)
      return `${date?.getDate()}rd ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
    else
      return `${date?.getDate()}th ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
  } catch (error) {
    throw error;
  }
}

export async function getFaqByTagIds(
  tagIds: number[]
): Promise<{ id: number; question: string; answer: string }[] | undefined> {
  try {
    let faqs: {
      id: number;
      question: string;
      answer: string;
    }[] = [];

    if (tagIds) {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.TAG_IDS}#${tagIds}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.FAQ, "getFaqByTagIds");

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FAQ, "getFaqByTagIds");

        if (tagIds.length > 0) {
          faqs = await getQueryManager()
            .createQueryBuilder(Taggable, "taggable")
            .select([
              "faq.id AS id",
              "faq.question AS question",
              "faq.answer AS answer",
            ])
            .where(
              "taggable.tag_id IN (:...tagIds) and taggable.taggable_type = 'Faq'",
              { tagIds }
            )
            .innerJoin(Faq, "faq", "faq.id = taggable.taggable_id")
            .limit(8)
            .getRawMany();
        }

        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.TAG_IDS}#${tagIds}`,
          JSON.stringify(faqs),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
      }
    }

    return faqs;
  } catch (err: any) {
    throw err;
  }
}

export async function getFaqsBySpecilizationId(specializationId: number) {
  try {
    let faqs: {
      id: number;
      question: string;
      answer: string;
    }[] = [];

    if (specializationId) {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.FAQ, "getFaqsBySpecilizationId");

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FAQ, "getFaqsBySpecilizationId");

        faqs = await getQueryManager()
          .createQueryBuilder(Tag, "tag")
          .select([
            "faq.id AS id",
            "faq.question AS question",
            "faq.answer AS answer",
          ])
          .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
          .innerJoin(
            Faq,
            "faq",
            "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
          )
          .where(
            "tag.owner_id = :specializationId AND tag.owner_type = 'Specialization'",
            {
              specializationId,
            }
          )
          .andWhere("faq.status_id = 1")
          .orderBy("faq.updated_at", "DESC")
          .getRawMany();

        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`,
          JSON.stringify(faqs),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
      }
    }

    return faqs;
  } catch (error: any) {
    throw error;
  }
}

export async function getFaqsByServiceId(serviceId: number) {
  try {
    let faqs: {
      id: number;
      question: string;
      answer: string;
    }[] = [];

    if (serviceId) {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.FAQ, "getFaqsByServiceId");

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FAQ, "getFaqsByServiceId");

        faqs = await getQueryManager()
          .createQueryBuilder(Tag, "tag")
          .select([
            "faq.id AS id",
            "faq.question AS question",
            "faq.answer AS answer",
          ])
          .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
          .innerJoin(
            Faq,
            "faq",
            "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
          )
          .where("tag.owner_id = :serviceId AND tag.owner_type = 'Service'", {
            serviceId,
          })
          .andWhere("faq.status_id = 1")
          .orderBy("faq.updated_at", "DESC")
          .getRawMany();

        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`,
          JSON.stringify(faqs),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
      }
    }

    return faqs;
  } catch (error: any) {
    throw error;
  }
}

export function convertYearToNumber(year: string): string | null {
  if (year) {
    const base64Year = year.substring(14);
    return Buffer.from(base64Year, "base64").toString("ascii");
  } else {
    return null;
  }
}
