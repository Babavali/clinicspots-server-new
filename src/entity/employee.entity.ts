import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { Blog } from "./blog.entity";
import { PatientStory } from "./patientStory.entity";

@Entity({ name: "employees" })
export class Employee {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  first_name!: string;

  @Column()
  last_name!: string;

  @Column()
  email!: string;

  @Column()
  title!: string;

  @Column()
  bio!: string;

  @Column()
  website!: string;

  @Column()
  email_verified_at!: Date;

  @Column()
  password!: string;

  @Column()
  remember_token!: string;

  @Column()
  is_active!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @OneToOne(() => Blog, (blog) => blog.employee)
  blog: Blog;

  @OneToOne(() => PatientStory, (patient_story) => patient_story.employee)
  patient_story: PatientStory;
}
