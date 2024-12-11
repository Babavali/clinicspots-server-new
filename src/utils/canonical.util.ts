import _ from "lodash";
import { PageOptionsDto } from "../dtos";

export function getCanonicalUrl(
  xPublicUrl: string,
  langCode?: string,
  pageOptionsDto?: PageOptionsDto
) {
  try {
    xPublicUrl = _.toLower(xPublicUrl);
    // remove 0 from beginning of page number
    const urlWithZeroRemoved = xPublicUrl?.replace(
      /\?page=0*([1-9]\d*)/g,
      "?page=$1"
    );
    const urlWithoutEndSlash = urlWithZeroRemoved.replace(/\/+$/, "");

    const indexOfPageString: number = urlWithoutEndSlash?.indexOf("page=");
    if (indexOfPageString >= 0) {
      if (
        urlWithoutEndSlash.slice(
          indexOfPageString + 5,
          urlWithoutEndSlash.length
        ) === "1" ||
        urlWithoutEndSlash.slice(
          indexOfPageString + 5,
          urlWithoutEndSlash.length
        ) === "0"
      ) {
        const frontendHost = "https://www.clinicspots.com";
        const frontendPath = urlWithoutEndSlash.slice(0, indexOfPageString - 1);
        let finalUrl =
          langCode && langCode.length > 0 && langCode !== "en"
            ? `${frontendHost}/${langCode}/${frontendPath}`
            : `${frontendHost}/${frontendPath}`;
        if (pageOptionsDto?.page && pageOptionsDto.page > 1) {
          finalUrl += `?page=${pageOptionsDto.page}`;
        }
        return finalUrl;
      }
    }

    const frontendHost = "https://www.clinicspots.com";
    const frontendPath = urlWithoutEndSlash;
    let finalUrl =
      langCode && langCode.length > 0 && langCode !== "en"
        ? `${frontendHost}/${langCode}${frontendPath}`
        : `${frontendHost}${frontendPath}`;
    if (pageOptionsDto?.page && pageOptionsDto.page > 1) {
      finalUrl += `?page=${pageOptionsDto.page}`;
    }
    return finalUrl;
  } catch (error) {
    throw error;
  }
}
