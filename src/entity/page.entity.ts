import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "pages" })
export class Page {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  url!: string;

  @Column()
  title!: string;

  @Column()
  canonical!: string;

  @Column()
  description!: string;

  @Column({ type: "simple-json" })
  meta_data!: any;

  @Column()
  redirect_url!: string;

  @Column()
  redirect_status!: number;

  @Column()
  type!: string;

  @Column()
  is_active!: number;

  @Column()
  youtube_link!: string;

  @Column()
  youtube_title!: string;

  @Column()
  youtube_description!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
}
