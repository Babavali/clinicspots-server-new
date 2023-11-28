import _ from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import { PageOptionsDto } from "../dtos";
import moment from "moment";
class PressReleaseService {
  protected pressReleaseRepository = container.cradle.pressReleaseRepository;

  async pressReleaseListing(pageOptionsDto: PageOptionsDto) {
    try {
      const pressReleases =
        await this.pressReleaseRepository.pressReleaseListing(pageOptionsDto);

      const resultedPressReleases = await Promise.all(
        pressReleases.data.map(async (pressRelease) => {
          return {
            title: pressRelease.title,
            description: pressRelease.description,
            published_on: moment(pressRelease.published_date).format(
              "Do MMMM, YYYY"
            ),
            press_link: pressRelease.press_link,
            banner: pressRelease?.banner_name
              ? {
                  url: getImageUrl(pressRelease?.banner_name) || null,
                  alt_text: `Press Release Banner Image`,
                }
              : {
                  url: null,
                  alt_text: `Press Release Banner Image`,
                },
          };
        })
      );
      return {
        press_release: resultedPressReleases,
        meta_data: pressReleases.meta,
      };
    } catch (error) {
      throw error;
    }
  }
}

export default PressReleaseService;
