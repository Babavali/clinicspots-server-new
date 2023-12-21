import { Entity, PrimaryGeneratedColumn, Column } from "typeorm";

@Entity({ name: "sitemaps" })
export class Sitemap {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  loc: string;

  @Column()
  lastmod: Date;

  @Column()
  changefreq: string;

  @Column()
  priority: number;

  @Column()
  type: string;

  @Column()
  file_path: string;

  @Column()
  batch: number;
}
