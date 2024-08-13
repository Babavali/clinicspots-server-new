import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "email_subscriptions" })
export class EmailSubscription {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  email_id!: string;

  @Column()
  status_id!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
