import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
} from "typeorm";
import { Slug } from "./slug.entity";

@Entity({ name: "costs" })
export class Cost {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  costable_id!: number;

  @Column()
  costable_type!: string;

  @Column()
  location_id!: number;

  @Column()
  location_type!: string;

  @Column()
  min!: number;

  @Column()
  avg!: number;

  @Column()
  max!: number;

  @Column()
  cost_page_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToOne(() => Slug, (slug) => slug.cost)
  slug: Slug;
}
