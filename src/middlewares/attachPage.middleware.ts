import { Request, Response, NextFunction } from "express";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { Page } from "../entity/page.entity";
import { getQueryManager } from "../core/dataLayes/manager";

const utilityService = container.cradle.utilityService;

export default async function (
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    // Skip page lookup for API endpoints
    if (req.path.startsWith('/api/')) {
      return next();
    }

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

      if (urlComponents?.pathname.length > 0) {
        const OriginalURL = urlComponents.pathname;
        /**
         * Last character should not be equals to '/'
         */
        const cleanPath = urlComponents.pathname.endsWith("/") 
          ? urlComponents.pathname.slice(0, -1)
          : urlComponents.pathname;

        try {
          const page = await getQueryManager()
            .createQueryBuilder(Page, "pages")
            .where("pages.url IN (:...urls)", {
              urls: [OriginalURL, cleanPath, `${cleanPath}/`],
            })
            .getOne();

          if (page) {
            utilityService.parseJSONFields(page);
            //@ts-ignore
            req.page = page;
          }
          
          //@ts-ignore
          req.siteUrl = req.header("X-PUBLIC-URL");
        } catch (err) {
          Logger.error("Error fetching page:", err);
          // Don't throw the error, just log it and continue
        }
      }
    } else {
      Logger.warn("X-PUBLIC-URL not provided, please provide it in header");
    }

    next();
  } catch (error) {
    Logger.error("Error in attachPage middleware:", error);
    next(error);
  }
}
