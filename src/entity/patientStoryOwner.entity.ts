import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from "typeorm";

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
}
