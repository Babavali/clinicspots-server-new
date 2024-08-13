import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "users" })
export class User {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  first_name!: string;

  @Column()
  last_name!: string;

  @Column()
  email!: string;

  @Column()
  password!: string;

  @Column()
  country_id!: number;

  @Column()
  phone!: string;

  @Column()
  phone_verified_at!: string;

  @Column()
  last_email_sent_at!: Date;

  @Column()
  date_of_birth!: string;

  @Column()
  gender!: string;

  @Column()
  blood_group!: string;

  @Column({ type: "simple-json" })
  address!: any;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
