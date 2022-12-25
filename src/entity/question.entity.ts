import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "questions" })
export class Question {
  @PrimaryColumn()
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
  status_id!: string;
  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
}
