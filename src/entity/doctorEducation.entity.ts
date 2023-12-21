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
import { Doctor } from "./doctor.entity";

@Entity({ name: "doctor_educations" })
export class DoctorEducation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  doctor_id: number;

  @Column()
  field_of_study: string;

  @Column()
  course: string;

  @Column()
  college: string;

  @Column()
  graduation_year: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.doctor_education)
  @JoinColumn({ name: "doctor_id", referencedColumnName: "id" })
  doctor: Doctor;
}
