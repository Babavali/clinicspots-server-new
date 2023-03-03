import { Page } from "../entity/page.entity";
import cls from "../plugins/cls";
import { AppDataSource } from "../loaders/dataSource";
import Logger from "../loaders/logger";

export default async function (req: any, _res: any, next: any) {
  try {
    Logger.info(req.header("X-PUBLIC-URL"));
    if (req.header("X-PUBLIC-URL")) {
      const urlComponents = new URL(req.header("X-PUBLIC-URL"));

      await cls.set(
        "X-PUBLIC-URL",
        /** Fetching only page query parameter */
        `${urlComponents?.pathname}${
          urlComponents.searchParams.get("page")
            ? `?page=${urlComponents.searchParams.get("page")}`
            : "" || ""
        }`
      );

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
        // await cls.set("page", page);
      }
    } else {
      console.error("X-PUBLIC-URL not provided, please provide it in header");
    }
    next();
  } catch (error) {
    console.error(error);
  }
}
