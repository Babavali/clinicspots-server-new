import { NextFunction, Request, Response } from "express";
import { Page } from "../entity/page.entity";
import { AppDataSource } from "../loaders/dataSource";
import Logger from "../loaders/logger";

export default async function (
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    if (req.header("X-PUBLIC-URL")) {
      const urlComponents = new URL(req.header("X-PUBLIC-URL")!);
      /** Fetching only page query parameter */
      //@ts-ignore
      req.xPublicUrl = `${urlComponents?.pathname}${
        urlComponents.searchParams.get("page")
          ? `?page=${urlComponents.searchParams.get("page")}`
          : "" || ""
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
