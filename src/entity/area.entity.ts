import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
  OneToMany,
  ManyToOne,
} from "typeorm";
import { City } from "./city.entity";
import { Country } from "./country.entity";
import { Facility } from "./facility.entity";

@Entity({ name: "areas" })
export class Area {
  @PrimaryColumn()
  id!: number;

  @Column()
  name!: string;

  @Column()
  city_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @Column()
  latitude!: number;

  @Column()
  longitude!: number;

  @Column()
  place_id!: string;

  @Column({ type: "simple-json" })
  metadata!: any;

  // @ManyToOne(() => City, (city) => city.area)
  // city: City;

  @OneToOne(() => Facility, (facility) => facility.area)
  facility: Facility;
}
