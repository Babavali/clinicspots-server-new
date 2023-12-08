import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "faq_speciality" })
export class FaqSpeciality {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  faq_id!: number;

  @Column()
  speciality_id!: number;

  @Column()
  speciality_type!: string;

  @Column()
  location_id!: number;

  @Column()
  location_type!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
}
