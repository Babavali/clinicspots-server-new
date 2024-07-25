import _ from "lodash";

export function getCanonicalUrl(xPublicUrl: string, langCode?: string) {
  try {
    xPublicUrl = _.toLower(xPublicUrl);
    // remove 0 from beginning of page number
    const urlWithZeroRemoved = xPublicUrl?.replace(
      /\?page=0*([1-9]\d*)/g,
      "?page=$1"
    );
    const urlWithoutEndSlash = urlWithZeroRemoved.replace(/\/+$/, "");

    const indexOfPageString: number = urlWithoutEndSlash?.indexOf("page=");
    if (indexOfPageString) {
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
        return langCode
          ? `${frontendHost}/${langCode}/${frontendPath}`
          : `${frontendHost}/${frontendPath}`;
      }
    }

    const frontendHost = "https://www.clinicspots.com";
    const frontendPath = urlWithoutEndSlash;
    return langCode
      ? `${frontendHost}/${langCode}${frontendPath}`
      : `${frontendHost}${frontendPath}`;
  } catch (error) {
    throw error;
  }
}
