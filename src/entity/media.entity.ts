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
import { Facility } from "./facility.entity";
import { Blog } from "./blog.entity";
import { Doctor } from "./doctor.entity";
import { PatientStory } from "./patientStory.entity";

@Entity({ name: "media" })
export class Media {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  entity_id!: number;

  @Column()
  entity_type!: string;

  @Column()
  name!: string;

  @Column()
  type!: string;

  @Column()
  public_url!: string;

  @Column()
  storage_path!: string;

  @Column()
  size_in_bytes!: string;

  @Column()
  purpose!: string;

  @Column()
  alt_tag!: string;

  @Column()
  source!: string;

  @Column()
  keyword!: string;

  @Column()
  status!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  /**
   * Relationships
   */

  @ManyToOne(() => Facility, (facility) => facility.media)
  @JoinColumn({ name: "entity_id" })
  facility: Facility;

  @ManyToOne(() => Doctor, (doctor) => doctor.media)
  @JoinColumn({ name: "entity_id", referencedColumnName: "id" })
  doctor: Doctor;

  @ManyToOne(() => Blog, (blog) => blog.media)
  @JoinColumn({ name: "entity_id", referencedColumnName: "id" })
  blog: Blog;

  @ManyToOne(() => PatientStory, (patient_story) => patient_story.media)
  @JoinColumn({ name: "entity_id", referencedColumnName: "id" })
  patient_story: PatientStory;
}
