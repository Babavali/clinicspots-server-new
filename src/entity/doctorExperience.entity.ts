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

@Entity({ name: "doctor_experiences" })
export class DoctorExperience {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  doctor_id: number;

  @Column()
  role: string;

  @Column()
  organisation: string;

  @Column()
  started_at: string;

  @Column()
  ended_at: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.doctor_experience)
  @JoinColumn({ name: "doctor_id", referencedColumnName: "id" })
  doctor: Doctor;
}
