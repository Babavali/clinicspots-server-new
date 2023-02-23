import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { Facility } from "./facility.entity";

@Entity({ name: "facility_ratings" })
export class FacilityRating {
  @PrimaryColumn()
  id!: number;

  @Column()
  facility_id!: number;

  @Column()
  rating!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  /**
   * Relationships
   */

  @ManyToOne(() => Facility, (facility) => facility.ratings)
  @JoinColumn({
    name: "facility_id",
    referencedColumnName: "id",
  })
  facility: Facility;
}
