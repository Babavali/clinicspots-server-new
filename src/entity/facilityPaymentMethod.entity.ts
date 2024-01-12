import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { Facility } from "./facility.entity";

@Entity({ name: "facility_payment_methods" })
export class FacilityPaymentMethod {
  @PrimaryGeneratedColumn()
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

  @ManyToOne(() => Facility, (facility) => facility.payment_methods)
  @JoinColumn({
    name: "facility_id",
    referencedColumnName: "id",
  })
  facility: Facility;
}
