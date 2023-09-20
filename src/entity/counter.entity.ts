import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "counter" })
export class Counter {
  @PrimaryColumn()
  id!: number;

  @Column()
  count!: number;

  @Column()
  type!: string;

  @Column()
  identifier!: string;

  @Column({ type: "simple-json" })
  meta_data!: any;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
