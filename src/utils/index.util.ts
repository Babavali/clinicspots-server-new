import { getQueryManager } from "../core/dataLayes/manager";
import { Faq, Taggable } from "../entity";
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

export function convertYearToNumber(year: string): string | null {
  if (year) {
    const base64Year = year.substring(14);
    return Buffer.from(base64Year, "base64").toString("ascii");
  } else {
    return null;
  }
}

export function sendRedisResponse(cacheResults: string) {
  return JSON.parse(cacheResults) === "null" ? null : JSON.parse(cacheResults);
}
