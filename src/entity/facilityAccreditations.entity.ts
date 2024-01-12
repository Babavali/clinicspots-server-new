import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToOne,
} from "typeorm";
import { Facility } from "./facility.entity";
import { Accreditator } from "./accreditator.entity";
@Entity({
  name: "facility_accreditations",
})
export class FacilityAccreditation {
  @PrimaryGeneratedColumn() id!: number;

  @Column() facility_id!: number;

  @Column() accreditator_id!: number;

  @CreateDateColumn() created_at!: Date;

  @UpdateDateColumn() updated_at!: Date;

  @OneToOne(() => Accreditator, (accreditator) => accreditator.accreditations)
  @JoinColumn({
    name: "accreditator_id",
    referencedColumnName: "id",
  })
  accreditator: Accreditator;

  @ManyToOne(() => Facility, (facility) => facility.accreditations)
  @JoinColumn({
    name: "facility_id",
    referencedColumnName: "id",
  })
  facility: Facility;
}
