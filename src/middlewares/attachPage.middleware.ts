import { NextFunction, Request, Response } from "express";
import { Page } from "../entity/page.entity";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { getQueryManager } from "../core/dataLayes/manager";

const utilityService = container.cradle.utilityService;

export default async function (
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    if (req.header("previousurl")) {
      const urlComponents = new URL(req.header("previousurl")!);
      //@ts-ignore
      req.previousURL = `${urlComponents?.pathname}${
        urlComponents.searchParams.get("page")
          ? `?page=${urlComponents.searchParams.get("page")}`
          : ""
      }`;
    }

    if (req.header("X-PUBLIC-URL")) {
      const urlComponents = new URL(req.header("X-PUBLIC-URL")!);
      Logger.info(`URL requesting => ${req.header("X-PUBLIC-URL")}`);
      /** Fetching only page query parameter */
      if (urlComponents?.pathname.endsWith("/")) {
        urlComponents.pathname = urlComponents.pathname.slice(0, -1);
      }
      //@ts-ignore
      req.xPublicUrl = `${urlComponents?.pathname}${
        urlComponents.searchParams.get("page")
          ? `?page=${urlComponents.searchParams.get("page")}`
          : ""
      }`;

      // Skip Page lookup for API endpoints
      if (req.path.startsWith('/api/')) {
        return next();
      }

      if (urlComponents?.pathname.length > 0) {
        const OriginalURL = urlComponents.pathname;
        /**
         * Last character should not be equals to '/'
         */
        urlComponents.pathname =
          urlComponents.pathname.substring(
            urlComponents.pathname.length - 1
          ) === "/"
            ? urlComponents.pathname.substring(
                0,
                urlComponents.pathname.length - 1
              )
            : urlComponents.pathname;

        const manager = await getQueryManager();
        const page = await manager
          .createQueryBuilder(Page, "pages")
          .select("pages")
          .where("pages.url IN (:...url)", {
            url: [
              OriginalURL,
              urlComponents.pathname,
              `${urlComponents.pathname}/`,
            ],
          })
          .getOne();

        utilityService.parseJSONFields(page);

        //@ts-ignore
        req.page = page;
        //@ts-ignore
        req.siteUrl = req.header("X-PUBLIC-URL");
      }
    } else {
      Logger.warn("X-PUBLIC-URL not provided, please provide it in header");
    }

    next();
  } catch (error) {
    next(error);
  }
}
