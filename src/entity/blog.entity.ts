import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { Facility } from "./facility.entity";

@Entity({ name: "blogs" })
export class Blog {
  @PrimaryColumn()
  id!: number;

  @Column()
  title!: string;

  @Column()
  description!: number;

  @Column()
  status_id!: number;

  @Column()
  author_id!: number;

  @Column()
  body!: string;

  @Column()
  parent_id!: number;

  @Column()
  author_type!: string;

  @Column()
  reviewed_by!: string;

  @Column()
  page_id!: number;

  @Column()
  type!: string;

  // @ManyToOne(() => City, (city) => city.area)
  // city: City;
  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
}
