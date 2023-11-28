import { getQueryManager } from "../core/dataLayes/manager";
import { PageMetaDto, PageDto, PageOptionsDto } from "../dtos";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import _ from "lodash";
import { PressRelease } from "../entity/pressRelease.entity";
import { Media } from "../entity";
class PressReleaseRepository {
  async pressReleaseListing(pageOptionsDto: PageOptionsDto) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.PRESS_RELEASE_LISTING}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.PRESS_RELEASE, this.pressReleaseListing.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.PRESS_RELEASE, this.pressReleaseListing.name);

        let pressReleaseListing = getQueryManager()
          .createQueryBuilder(PressRelease, "pressRelease")
          .select([
            "pressRelease.id AS id",
            "pressRelease.title AS title",
            "banner.name AS banner_name",
            "pressRelease.description AS description",
            "pressRelease.press_link AS press_link",
            "pressRelease.published_date AS published_date",
          ])
          .leftJoin(
            Media,
            "banner",
            "banner.entity_id = pressRelease.id AND banner.entity_type = 'PressRelease' AND banner.purpose = 'press_banner'"
          );

        const pressReleases = await pressReleaseListing
          .groupBy("pressRelease.id")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .orderBy("pressRelease.published_date", "DESC")
          .getRawMany();

        const total = await pressReleaseListing.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        const result = new PageDto(pressReleases, pageMetaDto);

        await redisClient.set(
          `${REDIS_KEYS.PRESS_RELEASE_LISTING}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );

        return result;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }
}

export default PressReleaseRepository;
