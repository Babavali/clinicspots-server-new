import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { FacilityAccreditation } from "./facilityAccreditations.entity";
@Entity({
  name: "accreditators",
})
export class Accreditator {
  @PrimaryColumn()
  id!: number;

  @Column()
  name!: string;

  @Column()
  abbreviation!: string;

  @Column()
  website!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToOne(
    () => FacilityAccreditation,
    (facilityAccreditation) => facilityAccreditation.accreditator
  )
  accreditations!: FacilityAccreditation;
}
