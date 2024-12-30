import { getQueryManager } from "../../../core/dataLayes/manager";
import { Page } from "../../../entity/page.entity";
import { Sitemap } from "../../../entity/sitemap.entity";

export default class Blog {
  protected batchNumber: number;
  protected offset = 0;

  constructor(batchNumber: number) {
    this.batchNumber = batchNumber;
  }
  async execute() {
    while (true) {
      const blogs = await getQueryManager()
        .createQueryBuilder(Page, "page")
        .select([
          "page.id AS id",
          "page.url AS url",
          "page.updated_at AS updated_at",
        ])
        .innerJoin(
          Blog,
          "blog",
          "blog.page_id = page.id AND blog.status_id = 1"
        )
        .where("type = 'simple_blog' AND is_active = 1")
        .limit(1000)
        .offset(this.offset)
        .getRawMany();
      if (blogs) {
        let sitemaps: {
          loc: string;
          lastmod: string;
          changefreq: string;
          priority: number;
          type: string;
          batch: number;
        }[] = [];
        blogs.forEach((blog) => {
          let sitemap = {
            loc: blog.url,
            lastmod: blog.updated_at,
            changefreq: "weekly",
            priority: 0.8,
            type: "blog",
            batch: this.batchNumber,
          };

          sitemaps.push(sitemap);
          getQueryManager()
            .createQueryBuilder()
            .insert()
            .into(Sitemap)
            .values({})
            .updateEntity(false)
            .execute();
        });
      } else {
        break;
      }
    }
  }
}
