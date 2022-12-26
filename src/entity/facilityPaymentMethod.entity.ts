import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from "typeorm";

@Entity({ name: "facility_payment_methods" })
export class FacilityPaymentMethod {
  @PrimaryColumn()
  id!: number;

  @Column()
  facility_id!: number;

  @Column()
  method!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
}
