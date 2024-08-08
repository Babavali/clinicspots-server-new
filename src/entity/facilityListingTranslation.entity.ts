import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "facility_listing_translation" })
export class FacilityListingTranslation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  translatable_id!: number;

  @Column()
  translatable_type!: string;

  @Column({ type: "simple-json" })
  translation!: any;

  @Column()
  language_code!: string;

  @Column()
  url!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @DeleteDateColumn()
  deleted_at!: Date;
}
