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

@Entity({ name: "slugs" })
export class Slug {
  @PrimaryColumn()
  id!: number;

  @Column()
  sluggable_id!: number;

  @Column()
  sluggable_type!: string;

  @Column()
  slug!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  /* Relations */
  @OneToOne(() => Facility, (facility) => facility.slug)
  @JoinColumn({ name: "sluggable_id" })
  facility: Facility;
}
