import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToMany,
  OneToOne,
  JoinColumn,
} from "typeorm";
import { Categorizable } from "./categorizable.entity";
import { Employee } from "./employee.entity";
import { Media } from "./media.entity";
import { PatientStoryOwner } from "./patientStoryOwner.entity";
import { Slug } from "./slug.entity";
import { Taggable } from "./taggable.entity";
@Entity({ name: "patient_stories" })
export class PatientStory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column()
  description: string;

  @Column()
  body: string;

  @Column()
  author_type: string;

  @Column()
  author_id: number;

  @Column()
  status_id: number;

  @Column()
  page_id: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;

  @OneToOne(() => Employee, (employee) => employee.patient_story)
  @JoinColumn({ name: "author_id" })
  employee: Employee;

  @OneToMany(
    () => Categorizable,
    (categorizable) => categorizable.patient_story
  )
  categorizable: Categorizable[];

  @OneToMany(() => Taggable, (taggable) => taggable.patient_story)
  taggable: Taggable[];

  @OneToOne(() => Slug, (slug) => slug.patient_story)
  slug: Slug;

  @OneToMany(
    () => PatientStoryOwner,
    (patientStory) => patientStory.patient_stories
  )
  patient_story_owners: PatientStoryOwner;

  @OneToMany(() => Media, (media) => media.patient_story)
  media: Media[];
}
