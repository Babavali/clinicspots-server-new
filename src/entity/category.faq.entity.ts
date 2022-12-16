import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
} from "typeorm";
import { Faq } from "./faq.entity";

@Entity({ name: "category_faq" })
export class CategoryFaq {
  @PrimaryColumn()
  id!: number;

  @Column()
  category_id!: number;
  @Column()
  faq_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
  @OneToMany(() => Faq, (faq) => faq.category)
  faqs!: Faq[];
  // @ManyToOne(() => Faq, (faq) => faq.category)
  // faq!: Faq[];
}
