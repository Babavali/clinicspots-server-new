import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { Area } from "./area.entity";
import { City } from "./city.entity";
import { Facility } from "./facility.entity";

@Entity({ name: "countries" })
export class Country {
  @PrimaryColumn()
  id!: number;

  @Column()
  code!: string;

  @Column()
  name!: string;

  @Column()
  phonecode!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  // @OneToOne(() => City, (city) => city.country)
  // city: City;

  @OneToOne(() => Facility, (facility) => facility.country)
  facility: Facility;
}
