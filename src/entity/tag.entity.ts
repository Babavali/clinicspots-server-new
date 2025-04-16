import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToMany,
} from "typeorm";
import { Taggable } from "./taggable.entity";

@Entity({ name: "tags" })
export class Tag {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  tag!: string;

  @Column()
  description!: string;

  @Column()
  owner_id!: number;

  @Column()
  owner_type!: string;

  @Column()
  status_id!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;

  @OneToMany(() => Taggable, (taggable) => taggable.tag)
  taggables: Taggable[];
}
