import {
  Entity,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity({ name: "facility_reviews" })
export class FacilityReview {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  facility_id!: number;

  @Column()
  review!: string;

  @Column()
  full_name!: string;

  @Column()
  service_id!: number;

  @Column()
  anonymity!: number;

  @Column()
  rating_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  /**
   * Relationships
   */
}
