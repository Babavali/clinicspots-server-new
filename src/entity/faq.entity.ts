import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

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

  @Column()
  on_facility_listing!: number;

  @Column()
  on_doctor_listing!: number;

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
