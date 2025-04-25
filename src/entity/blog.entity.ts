import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
  OneToMany,
} from "typeorm";
import { Slug } from "./slug.entity";
import { Employee } from "./employee.entity";
import { Doctor } from "./doctor.entity";
import { Categorizable } from "./categorizable.entity";
import { Taggable } from "./taggable.entity";
import { Media } from "./media.entity";
import { PublishedLogs } from "./publishedLogs";
@Entity({ name: "blogs" })
export class Blog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  title!: string;

  @Column()
  description!: number;

  @Column()
  status_id!: number;

  @Column()
  author_id!: number;

  @Column()
  body!: string;

  @Column()
  parent_id!: number;

  @Column()
  author_type!: string;

  @Column({ type: "simple-json" })
  meta_data!: any;

  @Column({ type: "simple-json" })
  trans_languages!: any;

  @Column({ type: "simple-json" })
  blog_faq!: any;

  @Column()
  reviewed_by!: string;

  @Column()
  page_id!: number;

  @Column()
  type!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @OneToOne(() => Slug, (slug) => slug.blog)
  slug: Slug;

  @OneToOne(() => Employee, (employee) => employee.blog)
  @JoinColumn({ name: "author_id" })
  employee: Employee;

  @OneToOne(() => Doctor, (doctor) => doctor.blog)
  @JoinColumn({ name: "reviewed_by" })
  doctor: Doctor;

  @OneToMany(() => Categorizable, (categorizable) => categorizable.blog)
  categorizable: Categorizable[];

  @OneToMany(() => Taggable, (taggable) => taggable.blog)
  taggable: Taggable[];

  @OneToMany(() => Media, (media) => media.blog)
  media: Media[];

  @OneToOne(() => PublishedLogs, (publishedLog) => publishedLog.blog)
  publishedLog: PublishedLogs;
}
