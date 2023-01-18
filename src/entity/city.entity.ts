import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToMany,
  OneToOne,
} from "typeorm";
import { Area } from "./area.entity";
import { Country } from "./country.entity";
import { Facility } from "./facility.entity";

@Entity({ name: "cities" })
export class City {
  @PrimaryColumn()
  id!: number;

  @Column()
  name!: string;

  @Column()
  state_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  // @OneToMany(() => Area, (area) => area.city)
  // area: Area[];

  @OneToOne(() => Facility, (facility) => facility.city)
  facility: Facility;

  // @OneToOne(() => Country, (country) => country.city)
  // country: Country;
}
