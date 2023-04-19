import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "leads" })
export class Lead {
  @PrimaryColumn()
  id: number;

  @Column()
  enquirer_name: string;

  @Column()
  enquirer_email: string;

  @Column()
  enquirer_phone: string;

  @Column()
  enquirer_relationship: string;

  @Column()
  message: string;

  @Column()
  enquirer_country_id: number;

  @Column()
  preferred_contact_means: string;

  @Column()
  category_id: number;

  @Column()
  lead_source: string;

  @Column()
  source_url: string;

  @Column()
  treatment_intensity: string;

  @Column()
  current_status: string;

  @Column()
  added: string;

  @Column()
  open: string;

  @Column()
  working: string;

  @Column()
  reports_awaited_from_patient: string;

  @Column()
  reports_sent_to_hospital: string;

  @Column()
  opinion_sent_to_patient: string;

  @Column()
  video_call_done: string;

  @Column()
  passport_awaited_from_patient: string;

  @Column()
  vil_awaited_from_hospital: string;

  @Column()
  vil_sent_to_patient: string;

  @Column()
  visa_received: string;

  @Column()
  ticket_received_from_patient: string;

  @Column()
  arrival_notification_sent_to_hospital: string;

  @Column()
  field_staff_assigned: string;

  @Column()
  patient_arrived: string;

  @Column()
  connected_with_patient: string;

  @Column()
  patient_demand_changes: string;

  @Column()
  ip: string;

  @Column()
  op: string;

  @Column()
  close: string;

  @Column()
  invalid: string;

  @Column()
  lost: string;

  @Column()
  nurture: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column()
  is_reserved: number;
}
