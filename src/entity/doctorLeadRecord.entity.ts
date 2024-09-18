import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "doctor_lead_records" })
export class DoctorLeadRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column()
  source: string;

  @Column()
  email: string;

  @Column()
  message: string;

  @Column()
  phone: string;

  @Column()
  city_id: number;

  @Column()
  form_position: string;

  @Column()
  sales_emp_id: number;

  @Column()
  current_status: string;

  @Column()
  plan: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
