import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "search_logs" })
export class SearchLogs {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  search_string!: string;

  @Column()
  search_type!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
