import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToMany,
  OneToOne,
} from "typeorm";
import { Answer } from "./answer.entity";
import { Slug } from "./slug.entity";
import { QuestionCategory } from "./questionCategory.entity";
import { PublishedLogs } from "./publishedLogs";

@Entity({ name: "questions" })
export class Question {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  title!: string;

  @Column()
  body!: string;

  @Column()
  author_id!: number;

  @Column()
  author_type!: string;
  @Column()
  anonymity!: number;
  @Column()
  patient_age!: number;
  @Column()
  patient_gender!: string;
  @Column()
  source_url!: string;
  @Column()
  status_id!: number;
  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @OneToMany(() => Answer, (answer) => answer.question)
  answers: Answer[];

  @OneToOne(() => Slug, (slug) => slug.question)
  slug: Slug;

  @OneToMany(
    () => QuestionCategory,
    (questionCategory) => questionCategory.question
  )
  questionCategory: QuestionCategory[];

  @OneToOne(() => PublishedLogs, (publishedLog) => publishedLog.question)
  publishedLog: PublishedLogs;
}
