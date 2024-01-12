import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToOne,
} from "typeorm";
import { Blog } from "./blog.entity";
import { Category } from "./category.entity";
import { PatientStory } from "./patientStory.entity";

@Entity({ name: "categorizables" })
export class Categorizable {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  categorizable_id!: number;

  @Column()
  categorizable_type!: string;

  @Column()
  category_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @ManyToOne(() => Blog, (blog) => blog.categorizable)
  @JoinColumn({ name: "categorizable_id", referencedColumnName: "id" })
  blog: Blog;

  @ManyToOne(() => PatientStory, (patient_story) => patient_story.categorizable)
  @JoinColumn({ name: "categorizable_id", referencedColumnName: "id" })
  patient_story: PatientStory;

  @OneToOne(() => Category, (category) => category.categorizable)
  @JoinColumn({ name: "category_id" })
  category: Category;
}
