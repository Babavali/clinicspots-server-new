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
@Entity({ name: "areas" })
export class Area {
  @PrimaryGeneratedColumn()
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

  @OneToOne(() => Slug, (slug) => slug.area)
  slug: Slug;

  @OneToOne(() => Facility, (facility) => facility.area)
  facility: Facility;
}
