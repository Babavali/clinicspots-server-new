import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToOne,
  JoinColumn,
  ManyToOne,
} from "typeorm";
import { PatientStory } from "./patientStory.entity";
import { Facility } from "./facility.entity";

@Entity({ name: "patient_story_owners" })
export class PatientStoryOwner {
  @PrimaryColumn()
  id!: number;

  @Column()
  patient_story_owner_type!: string;

  @Column()
  patient_story_owner_id!: number;

  @Column()
  patient_story_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @ManyToOne(() => PatientStory, (patientStory) => patientStory.story)
  @JoinColumn({
    name: "patient_story_id",
    referencedColumnName: "id",
  })
  patientStories!: PatientStory;

  @ManyToOne(() => Facility, (facility) => facility.patientStories)
  @JoinColumn({
    name: "patient_story_owner_id",
    referencedColumnName: "id",
  })
  facility!: Facility;
}
