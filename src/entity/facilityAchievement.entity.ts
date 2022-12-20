import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  DeleteDateColumn,
} from "typeorm";
import { Facility } from "./facility.entity";

@Entity({
  name: "facility_achievements",
})
export class FacilityAchievement {
  @PrimaryColumn()
  id!: number;

  @Column()
  facility_id!: number;

  @Column()
  name!: string;

  @Column()
  year!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  /**
   * Relationships
   */
  // @ManyToOne(() => Facility, (facility) => facility.facilityAchievements)
  // @JoinColumn({
  //   name: "facility_id",
  //   referencedColumnName: "id",
  // })
  // facility!: Facility;
}
