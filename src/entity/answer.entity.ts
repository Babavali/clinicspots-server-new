import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { Question } from "./question.entity";
import { Doctor } from "./doctor.entity";

@Entity({ name: "answers" })
export class Answer {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  body!: string;

  @Column()
  author_id!: number;

  @Column()
  author_type!: string;

  @Column()
  question_id!: number;

  @Column()
  status_id!: number;

  @Column()
  viewed_at!: Date;

  @Column()
  upvotes!: number;

  @Column()
  downvotes!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @ManyToOne(() => Question, (question) => question.answers)
  @JoinColumn({ name: "question_id", referencedColumnName: "id" })
  question: Question;

  @ManyToOne(() => Doctor, (doctor) => doctor.answers)
  @JoinColumn({ name: "author_id", referencedColumnName: "id" })
  doctor: Doctor;
}
