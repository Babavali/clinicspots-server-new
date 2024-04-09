import { getQueryManager } from "../core/dataLayes/manager";
import { Faq, Taggable } from "../entity";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "./enums/entity.enum";
import { EXPIRY } from "./enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "./enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "./logging.util";

export function formatDate(date: Date) {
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

    const day = date?.getDate();
    const suffix =
      day >= 11 && day <= 13
        ? "th"
        : day % 10 === 1
        ? "st"
        : day % 10 === 2
        ? "nd"
        : day % 10 === 3
        ? "rd"
        : "th";

    return `${day}${suffix} ${monthNames[date?.getMonth()]} '${
      date?.getFullYear() % 100
    }`;
  } catch (error) {
    throw error;
  }
}

export function getLastEditAttribute(updated_at: Date, created_at: Date) {
  try {
    const monthNames: string[] = [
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

    let day;
    let suffix;
    if (updated_at?.valueOf() > created_at?.valueOf()) {
      day = updated_at?.getDate();
      suffix =
        day >= 11 && day <= 13
          ? "th"
          : day % 10 === 1
          ? "st"
          : day % 10 === 2
          ? "nd"
          : day % 10 === 3
          ? "rd"
          : "th";

      return `${day}${suffix} ${monthNames[updated_at?.getMonth()]} '${
        updated_at?.getFullYear() % 100
      }`;
    } else {
      day = created_at?.getDate();
      suffix =
        day >= 11 && day <= 13
          ? "th"
          : day % 10 === 1
          ? "st"
          : day % 10 === 2
          ? "nd"
          : day % 10 === 3
          ? "rd"
          : "th";

      return `${day}${suffix} ${monthNames[created_at?.getMonth()]} '${
        created_at?.getFullYear() % 100
      }`;
    }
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
    // Check if the year is already a number
    if (!isNaN(Number(year))) {
      // If it's a number, return it as it is
      return year;
    } else {
      console.log(year);

      const base64Year = year?.substring(14);
      return Buffer.from(base64Year, "base64").toString("ascii");
    }
  } else {
    return null;
  }
}

export function sendRedisResponse(cacheResults: string) {
  return JSON.parse(cacheResults) === "null" ? null : JSON.parse(cacheResults);
}
