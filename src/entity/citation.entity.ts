import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { DoctorCitation } from "./doctorCitation.entity";

@Entity({ name: "citations" })
export class Citation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  paper_name: string;

  @Column()
  paper_link: string;

  @Column()
  published_year: string;

  @Column()
  description: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;

  @OneToOne(() => DoctorCitation, (doctor_citation) => doctor_citation.citation)
  doctor_citation: DoctorCitation;
}
