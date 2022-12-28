import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "doctor_educations" })
export class DoctorEducation {
  @PrimaryColumn()
  id: number;

  @Column()
  doctor_id: number;

  @Column()
  field_of_study: string;

  @Column()
  course: string;

  @Column()
  college: string;

  @Column()
  graduation_year: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}
