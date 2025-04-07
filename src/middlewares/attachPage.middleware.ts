import { NextFunction, Request, Response } from "express";
import { Page } from "../entity/page.entity";
import { AppDataSource } from "../loaders/dataSource";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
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
      try {
        const publicUrl = req.header("X-PUBLIC-URL")!;
        // Remove any duplicate protocol+domain combinations
        const cleanUrl = publicUrl.replace(/https?:\/\/[^\/]+(https?:\/\/[^\/]+)/, '$1');
        const urlComponents = new URL(cleanUrl);
        // Logger.info(`URL requesting => ${cleanUrl}`);
        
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
          urlComponents.pathname =
            urlComponents.pathname.substring(
              urlComponents.pathname.length - 1
            ) === "/"
              ? urlComponents.pathname.substring(
                  0,
                  urlComponents.pathname.length - 1
                )
              : urlComponents.pathname;

          try {
            const page = await AppDataSource.createQueryBuilder()
              .select("pages")
              .from(Page, "pages")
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
          } catch (dbError) {
            Logger.error("Error fetching page from database:", dbError);
            throw dbError;
          }
        }
      } catch (error) {
        Logger.error(`Error processing X-PUBLIC-URL: ${error}`);
        return next(error);
      }
    } else {
      Logger.warn("X-PUBLIC-URL not provided, please provide it in header");
    }

    return next();
  } catch (error) {
    if (!_res.headersSent) {
      return next(error);
    }
  }
}
