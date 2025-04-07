import { NextFunction, Response } from "express";
import { NotFound } from "../exceptions";
import { CustomRequest } from "../utils/type";

export default async function (
  req: CustomRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (res.headersSent) {
      return;
    }

    const Page = req.page;

    if (Page && Page.is_active !== 1) {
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

      return res.status(200).json({
        redirect: true,
        redirect_url_path: UrlComponents.pathname,
        redirect_url_query: UrlComponents.search,
        redirect_status_code: Page.redirect_status || 301,
      });
    }

    next();
  } catch (error) {
    if (!res.headersSent) {
      next(error);
    }
  }
}
