import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
} from "typeorm";
import { Category } from "./category.entity";
import { CategoryFaq } from "./category.faq.entity";

@Entity({ name: "faqs" })
export class Faq {
  @PrimaryColumn()
  id!: number;

  @Column()
  question!: string;

  @Column()
  answer!: string;

  @Column()
  status_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
  // @OneToMany(() => Category, (category) => category.faq)
  // category!: Category[];
  // @ManyToOne(() => CategoryFaq, (faq) => faq.faqs)
  // category!: CategoryFaq[];
}
