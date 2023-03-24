import {
  Entity,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
} from "typeorm";
import { Doctor } from "./doctor.entity";

@Entity({ name: "doctor_ratings" })
export class DoctorRating {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  doctor_id!: number;

  @Column()
  rating!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  /**
   * Relationships
   */

  @ManyToOne(() => Doctor, (doctor) => doctor.ratings)
  @JoinColumn({
    name: "doctor_id",
    referencedColumnName: "id",
  })
  doctor: Doctor;
}
