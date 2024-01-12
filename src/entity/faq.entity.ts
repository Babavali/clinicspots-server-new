import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "faqs" })
export class Faq {
  @PrimaryGeneratedColumn()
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
