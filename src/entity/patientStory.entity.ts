import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  JoinColumn,
  ManyToOne,
  OneToOne,
  OneToMany,
} from "typeorm";
import { Facility } from "./facility.entity";
import { PatientStoryOwner } from "./patientStoryOwner.entity";

@Entity({ name: "patient_stories" })
export class PatientStory {
  @PrimaryColumn()
  id!: number;

  @Column()
  title!: string;

  @Column()
  description!: string;

  @Column()
  body!: string;

  @Column()
  author_type!: string;

  @Column()
  author_id!: number;

  @Column()
  status_id!: number;

  @Column()
  page_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @OneToMany(
    () => PatientStoryOwner,
    (patientStory) => patientStory.patientStories
  )
  story: PatientStoryOwner;
}
