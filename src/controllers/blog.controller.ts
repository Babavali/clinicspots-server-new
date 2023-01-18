import { Request, Response } from "express";
import { container } from "../loaders/container";
import { internalError } from "../utils/responses.util";
class BlogController {
  protected blogService = container.cradle.blogService;
  constructor() {
    this.blogPage = this.blogPage.bind(this);
  }

  async blogPage(req: Request, res: Response) {
    try {
      const blog = req?.params?.blog_slug;
      const result = await this.blogService.blogPage(blog);
      res.status(200).json(result);
    } catch (err: any) {
      return err.handle?.(res) || internalError(res, err.message);
    }
  }
}

export default BlogController;
