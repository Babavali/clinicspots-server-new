import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
} from "typeorm";
import { Category } from "./category.entity";
import { Faq } from "./faq.entity";

@Entity({ name: "category_faq" })
export class CategoryFaq {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  category_id!: number;
  @Column()
  faq_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @JoinColumn({ name: "category_id", referencedColumnName: "id" })
  category: Category;

  @JoinColumn({ name: "faq_id", referencedColumnName: "id" })
  faq: Faq;

  //   @OneToMany(() => Faq, (faq) => faq.category)
  //   faqs!: Faq[];
  // @ManyToOne(() => Faq, (faq) => faq.category)
  // faq!: Faq[];
}
