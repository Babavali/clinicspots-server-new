import {
  Entity,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity({ name: "doctor_reviews" })
export class DoctorReview {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  doctor_id!: number;

  @Column()
  review!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  /**
   * Relationships
   */
}
