import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { Categorizable } from "./categorizable.entity";
import { Slug } from "./slug.entity";
import { QuestionCategory } from "./questionCategory.entity";

@Entity({ name: "categories" })
export class Category {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  name!: string;

  @Column()
  parent_id!: number;

  @Column()
  facility_listing_type!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @OneToOne(() => Categorizable, (categorizable) => categorizable.category)
  categorizable: Categorizable;

  @OneToOne(() => Slug, (slug) => slug.category)
  slug: Slug;

  @OneToOne(
    () => QuestionCategory,
    (questionCategory) => questionCategory.category
  )
  questionCategory: QuestionCategory;
}
