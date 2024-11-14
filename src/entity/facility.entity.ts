import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToMany,
  OneToOne,
  JoinColumn,
} from "typeorm";
import { DoctorVisit } from "./doctorVisit.entity";
import { Slug } from "./slug.entity";
import { FacilityAmenity } from "./facilityAmenity.entity";
import { FacilityAccreditation } from "./facilityAccreditations.entity";
import { PatientStoryOwner } from "./patientStoryOwner.entity";
import { FacilityPhone } from "./facilityPhone.entity";
import { Area } from "./area.entity";
import { City } from "./city.entity";
import { Country } from "./country.entity";
import { FacilityAchievement } from "./facilityAchievement.entity";
import { FacilityPaymentMethod } from "./facilityPaymentMethod.entity";
import { Media } from "./media.entity";
@Entity({ name: "facilities" })
export class Facility {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  organization_id: number;

  @Column()
  type: string;

  @Column()
  name: string;

  @Column()
  about: string;

  @Column()
  established_in: number;

  @Column()
  website: string;

  @Column()
  beds: string;

  @Column()
  ambulance: string;

  @Column()
  emergency_number: string;

  @Column()
  address_line: string;

  @Column()
  additional_address_line: string;

  @Column()
  landmark: string;

  @Column()
  area_id: number;

  @Column()
  city_id: number;

  @Column()
  country_id: number;

  @Column()
  latitude: number;

  @Column()
  longitude: number;

  @Column()
  status_id: number;

  @Column({ type: "simple-json" })
  meta_data: any;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;

  @Column()
  is_mt_associated: number;

  @Column()
  youtube_link: string;

  @Column()
  whatsapp_number!: string;

  @Column()
  gmb_review_url!: string;

  @Column()
  google_map_link!: string;

  /* Relations */

  @OneToOne(() => Slug, (slug) => slug.facility)
  slug: Slug;

  @OneToMany(() => DoctorVisit, (doctor_visits) => doctor_visits.facility)
  @JoinColumn({ name: "id" })
  doctor_visits: DoctorVisit[];

  @OneToMany(
    () => FacilityAmenity,
    (facility_amenity) => facility_amenity.facility
  )
  amenities: FacilityAmenity[];

  @OneToMany(() => PatientStoryOwner, (patient_story) => patient_story.facility)
  patient_stories: PatientStoryOwner[];

  @OneToMany(
    () => FacilityAccreditation,
    (facility_accreditation) => facility_accreditation.facility
  )
  accreditations: FacilityAccreditation[];

  @OneToMany(() => FacilityPhone, (facility_phone) => facility_phone.facility)
  phones: FacilityPhone[];

  @OneToMany(
    () => FacilityPaymentMethod,
    (facility_payment_method) => facility_payment_method.facility
  )
  payment_methods: FacilityPaymentMethod[];

  @OneToOne(() => Area, (area) => area.facility)
  @JoinColumn({
    name: "area_id",
  })
  area: Area;

  @OneToOne(() => City, (city) => city.facility)
  @JoinColumn({
    name: "city_id",
  })
  city: City;

  @OneToOne(() => Country, (country) => country.facility)
  @JoinColumn({
    name: "country_id",
  })
  country: Country;

  @OneToMany(
    () => FacilityAchievement,
    (facility_achievements) => facility_achievements.facility
  )
  achievements: FacilityAchievement[];

  @OneToMany(() => Media, (media) => media.facility)
  media: Media[];
}
