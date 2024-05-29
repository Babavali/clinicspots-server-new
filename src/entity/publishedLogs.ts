import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToOne,
  JoinColumn,
} from "typeorm";
import { Blog } from "./blog.entity";
import { Question } from "./question.entity";

@Entity({ name: "published_logs" })
export class PublishedLogs {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  entity_id!: number;

  @Column()
  entity_type!: string;

  @CreateDateColumn()
  published_on!: Date;

  @OneToOne(() => Blog, (blog) => blog.publishedLog)
  @JoinColumn({ name: "entity_id" })
  blog: Blog;

  @OneToOne(() => Question, (question) => question.publishedLog)
  @JoinColumn({ name: "entity_id" })
  question: Question;
}
