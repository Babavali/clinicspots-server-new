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

@Entity({ name: "doctor_registrations" })
export class DoctorRegistration {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  doctor_id: number;

  @Column()
  registration_number: string;

  @Column()
  yer_registered: string;

  @Column()
  council_name: string;

  @Column()
  verification_status: string;

  @Column()
  verification_remarks: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.doctor_registration)
  @JoinColumn({ name: "doctor_id", referencedColumnName: "id" })
  doctor: Doctor;
}
