import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToOne,
} from "typeorm";
import { Question } from "./question.entity";
import { Category } from "./category.entity";

@Entity({ name: "question_category" })
export class QuestionCategory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  question_id!: number;

  @Column()
  category_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @ManyToOne(() => Question, (question) => question.questionCategory)
  @JoinColumn({ name: "question_id", referencedColumnName: "id" })
  question: Question;

  @OneToOne(() => Category, (category) => category.questionCategory)
  @JoinColumn({ name: "category_id" })
  category: Category;
}
