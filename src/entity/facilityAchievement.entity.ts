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

@Entity({
  name: "facility_achievements",
})
export class FacilityAchievement {
  @PrimaryGeneratedColumn()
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
  @ManyToOne(() => Facility, (facility) => facility.achievements)
  @JoinColumn({
    name: "facility_id",
    referencedColumnName: "id",
  })
  facility: Facility;
}
