import { NextFunction, Request, Response } from "express";
import { NotFound } from "../exceptions";
import { Page } from "../entity";
import Logger from "../loaders/logger";
// import cls from "../plugins/cls";
// import errorHandler from "./errorHandler";

export default async function (
  req: Request & { page: Page },
  res: Response,
  next: NextFunction
) {
  const Page = req.page;

  //@ts-ignore
  Logger.log(Page, typeof Page, typeof Page?.a);
  if (typeof Page !== "undefined" && !Page?.is_active) {
    // when page is deactivated
    throw new NotFound({ message: "Page is Deactivated" });
  }

  if (Page?.redirect_url && Page?.type === "old_page") {
    /**
     * changing the redirected_url string to URL object for getting
     * query(?) and pathname quicker rather than doing regex
     */
    const UrlComponents = new URL(
      "https://clinicspots.com" + Page.redirect_url
    );
    res.status(200).json({
      redirect: true,
      redirect_url_path: UrlComponents.pathname,
      redirect_url_query: UrlComponents.search,
      redirect_status_code: Page.redirect_status || 301,
    });
  }
  next();
}
