import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from "typeorm";
import { Page } from "./page.entity";
import { Slug } from "./slug.entity";

@Entity({ name: "costs" })
export class Cost {
  @PrimaryColumn()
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

  @OneToOne(() => Page, (page) => page.cost)
  @JoinColumn({ name: "cost_page_id" })
  
  page: Page;

}