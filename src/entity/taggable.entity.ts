import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToOne,
} from "typeorm";
import { Blog } from "./blog.entity";
import { PatientStory } from "./patientStory.entity";
import { Tag } from "./tag.entity";

@Entity({ name: "taggables" })
export class Taggable {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  tag_id!: number;

  @Column()
  taggable_id!: number;

  @Column()
  taggable_type!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @ManyToOne(() => Blog, (blog) => blog.taggable)
  @JoinColumn({ name: "taggable_id", referencedColumnName: "id" })
  blog: Blog;

  @ManyToOne(() => PatientStory, (patient_story) => patient_story.taggable)
  @JoinColumn({ name: "taggable_id", referencedColumnName: "id" })
  patient_story: PatientStory;

  @OneToOne(() => Tag, (tag) => tag.taggable)
  @JoinColumn({ name: "tag_id" })
  tag: Tag;
}
