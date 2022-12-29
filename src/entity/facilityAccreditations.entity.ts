import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "facility_accreditations" })
export class FacilityAccreditation {
  @PrimaryColumn()
  id!: number;

  @Column()
  facility_id!: number;

  @Column()
  accreditator_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
