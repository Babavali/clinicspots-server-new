import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { Facility } from "./facility.entity";

@Entity({ name: "facility_amenities" })
export class FacilityAmenity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  facility_id: number;

  @Column()
  name: string;

  @Column()
  type: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  /* Relations */

  @ManyToOne(() => Facility, (facility) => facility.amenities)
  @JoinColumn({ name: "facility_id", referencedColumnName: "id" })
  facility: Facility;
}
