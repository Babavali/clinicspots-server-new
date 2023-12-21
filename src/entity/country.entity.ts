import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { Facility } from "./facility.entity";
import { Slug } from "./slug.entity";

@Entity({ name: "countries" })
export class Country {
  @PrimaryGeneratedColumn()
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

  @OneToOne(() => Slug, (slug) => slug.country)
  slug: Slug;

  @OneToOne(() => Facility, (facility) => facility.country)
  facility: Facility;
}
