import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from "typeorm";
import { Facility } from "./facility.entity";
import { Blog } from "./blog.entity";
import { Category } from "./category.entity";
import { City } from "./city.entity";
import { Specialization } from "./specialization.entity";
import { Doctor } from "./doctor.entity";
import { Question } from "./question.entity";
import { PatientStory } from "./patientStory.entity";
import { Cost } from "./cost.entity";
import { Service } from "./service.entity";
import { Area } from "./area.entity";
import { Country } from "./country.entity";

@Entity({ name: "slugs" })
export class Slug {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  sluggable_id!: number;

  @Column()
  sluggable_type!: string;

  @Column()
  slug!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  /* Relations */
  @OneToOne(() => Facility, (facility) => facility.slug)
  @JoinColumn({ name: "sluggable_id" })
  facility: Facility;

  @OneToOne(() => Blog, (blog) => blog.slug)
  @JoinColumn({ name: "sluggable_id" })
  blog: Blog;

  @OneToOne(() => PatientStory, (patient_story) => patient_story.slug)
  @JoinColumn({ name: "sluggable_id" })
  patient_story: PatientStory;

  @OneToOne(() => Cost, (cost) => cost.slug)
  @JoinColumn({ name: "sluggable_id" })
  cost: Cost;

  @OneToOne(() => Category, (category) => category.slug)
  @JoinColumn({ name: "sluggable_id" })
  category: Category;

  @OneToOne(() => City, (city) => city.slug)
  @JoinColumn({ name: "sluggable_id" })
  city: City;

  @OneToOne(() => Country, (country) => country.slug)
  @JoinColumn({ name: "sluggable_id" })
  country: Country;
  @OneToOne(() => Area, (area) => area.slug)
  @JoinColumn({ name: "sluggable_id" })
  area: Area;

  @OneToOne(() => Specialization, (specialization) => specialization.slug)
  @JoinColumn({ name: "sluggable_id" })
  specialization: Specialization;

  @OneToOne(() => Service, (service) => service.slug)
  @JoinColumn({ name: "sluggable_id" })
  service: Service;

  @OneToOne(() => Doctor, (doctor) => doctor.slug)
  @JoinColumn({ name: "sluggable_id" })
  doctor: Doctor;

  @OneToOne(() => Question, (question) => question.slug)
  @JoinColumn({ name: "sluggable_id" })
  question: Question;
}
