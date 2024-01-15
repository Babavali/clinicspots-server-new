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
import { Doctor } from "./doctor.entity";
import { Citation } from "./citation.entity";

@Entity({ name: "citation_doctor" })
export class DoctorCitation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  doctor_id: number;

  @Column()
  citation_id: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.doctor_citation)
  @JoinColumn({ name: "doctor_id", referencedColumnName: "id" })
  doctor: Doctor;

  @OneToOne(() => Citation, (citation) => citation.doctor_citation)
  @JoinColumn({ name: "citation_id" })
  citation: Citation;
}
