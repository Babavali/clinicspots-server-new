import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  OneToMany,
  OneToOne,
  JoinColumn,
  // ManyToMany,
  // ManyToMany,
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
// import { PatientStory } from "./patientStory.entity";
// import { PatientStory } from "./patientStory.entity";
@Entity({ name: "facilities" })
export class Facility {
  @PrimaryColumn()
  id: number;

  @Column()
  organisation_id: number;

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

  /* Relations */

  @OneToOne(() => Slug, (slug) => slug.facility)
  slug: Slug;

  @OneToMany(() => DoctorVisit, (doctorVisit) => doctorVisit.facility)
  @JoinColumn({ name: "id" })
  doctorVisits: DoctorVisit[];

  @OneToMany(
    () => FacilityAmenity,
    (facilityAmenity) => facilityAmenity.facility
  )
  amenities: FacilityAmenity[];



  @OneToMany(
    () => FacilityAccreditation,
    (facilityAccreditation) => facilityAccreditation.facility
  )
  accreditations: FacilityAccreditation[];

  @OneToMany(() => FacilityPhone, (facilityPhone) => facilityPhone.facility)
  phones: FacilityPhone[];

  @OneToMany(
    () => FacilityPaymentMethod,
    (facilityPaymentMethod) => facilityPaymentMethod.facility
  )
  paymentMethods: FacilityPaymentMethod[];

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


  // @ManyToMany(() => PatientStory, (PatientStory) => PatientStory.facility)
  // PatientStory: PatientStory[]

  @OneToMany(() => PatientStoryOwner, (patientStory) => patientStory.facility)
  patient_stories: PatientStoryOwner[];
  @OneToMany(
    () => FacilityAchievement,
    (facilityAchievements) => facilityAchievements.facility
  )
  achievements: FacilityAchievement[];

  @OneToMany(() => Media, (media) => media.facility)
  media: Media[];
}
