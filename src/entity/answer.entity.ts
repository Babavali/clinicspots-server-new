import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "answers" })
export class Answer {
  @PrimaryColumn()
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
  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
}
