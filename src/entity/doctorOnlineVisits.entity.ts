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

@Entity({ name: "doctor_online_visits" })
export class DoctorOnlineVisit {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  doctor_id!: number;

  @Column()
  fee!: number;

  @Column({ type: "simple-json" })
  visiting_hours!: any;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.doctor_online_visits)
  @JoinColumn({ name: "doctor_id", referencedColumnName: "id" })
  doctor: Doctor;
}