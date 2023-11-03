import {
  Entity,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  PrimaryGeneratedColumn,
  DeleteDateColumn,
} from "typeorm";

@Entity({ name: "reviews" })
export class Review {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  entity_id!: number;

  @Column()
  entity_type!: string;

  @Column()
  review!: string;

  @Column()
  full_name!: string;

  @Column()
  service_id!: number;

  @Column()
  anonymity!: number;

  @Column()
  rating!: number;

  @Column()
  status_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  /**
   * Relationships
   */
}
