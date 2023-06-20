import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "partner_lead_records" })
export class PartnerLeadRecord {
  @PrimaryColumn()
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

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
