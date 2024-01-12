import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "impressions" })
export class Impression {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  impressionable_id!: number;

  @Column()
  count!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
