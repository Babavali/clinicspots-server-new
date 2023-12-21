import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { Facility } from "./facility.entity";

@Entity({ name: "facility_phones" })
export class FacilityPhone {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  facility_id!: number;

  @Column()
  phone!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  /**
   * Relationships
   */

  @ManyToOne(() => Facility, (facility) => facility.phones)
  @JoinColumn({
    name: "facility_id",
    referencedColumnName: "id",
  })
  facility: Facility;
}
