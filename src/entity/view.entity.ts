import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "views" })
export class View {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  viewable_id!: number;

  @Column()
  viewable_type!: string;

  @Column()
  count!: number;

  @Column()
  viewed_at!: Date;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
