import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from "typeorm";
import { Facility } from "./facility.entity";
import { Slug } from "./slug.entity";
import { Doctor } from "./doctor.entity";
import { State } from "./state.entity";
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

  @OneToOne(() => State, (state) => state.city)
  @JoinColumn({
    name: "state_id",
  })
  state: State;

  @OneToOne(() => Slug, (slug) => slug.city)
  slug: Slug;

  @OneToOne(() => Doctor, (doctor) => doctor.city)
  doctor: Doctor;
}
