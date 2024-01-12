import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  JoinColumn,
  ManyToOne,
} from "typeorm";
import { PatientStory } from "./patientStory.entity";
import { Facility } from "./facility.entity";
import { Doctor } from "./doctor.entity";

@Entity({ name: "patient_story_owners" })
export class PatientStoryOwner {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  patient_story_owner_type: string;

  @Column()
  patient_story_owner_id: number;

  @Column()
  patient_story_id: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;

  @ManyToOne(
    () => PatientStory,
    (patient_story) => patient_story.patient_story_owners
  )
  @JoinColumn({
    name: "patient_story_id",
    referencedColumnName: "id",
  })
  patient_stories: PatientStory;

  @ManyToOne(() => Facility, (facility) => facility.patient_stories)
  @JoinColumn({
    name: "patient_story_owner_id",
    referencedColumnName: "id",
  })
  facility: Facility;

  @ManyToOne(() => Doctor, (doctor) => doctor.patient_stories)
  @JoinColumn({
    name: "patient_story_owner_id",
    referencedColumnName: "id",
  })
  doctor: Doctor;
}
