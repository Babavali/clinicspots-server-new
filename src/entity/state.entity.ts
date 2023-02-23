import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { City } from "./city.entity";

@Entity({ name: "states" })
export class State {
  @PrimaryColumn()
  id!: number;

  @Column()
  name!: string;

  @Column()
  country_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @OneToOne(() => City, (city) => city.state)
  city: City;
}
