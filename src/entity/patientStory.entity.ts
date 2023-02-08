import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToMany,
  OneToOne,
  JoinColumn,
  // ManyToMany,
  // JoinTable,
  // JoinTable,
  // ManyToMany,
} from "typeorm";
import { Categorizable } from "./categorizable.entity";
import { City } from "./city.entity";
import { Employee } from "./employee.entity";
// import { Facility } from "./facility.entity";
// import { Facility } from "./facility.entity";
import { PatientStoryOwner } from "./patientStoryOwner.entity";
import { Slug } from "./slug.entity";
import { Taggable } from "./taggable.entity";
@Entity({ name: "patient_stories" })
export class PatientStory {
  @PrimaryColumn()
  id: number;

  @Column()
  title: string;

  @Column()
  description: string;

  @Column()
  body: string;

  @Column()
  author_type: string;

  @Column()
  author_id: number;

  @Column()
  status_id: number;

  @Column()
  page_id: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;



  @OneToOne(() => Employee, (employee) => employee.patientStory)
  @JoinColumn({ name: "author_id" })
  employee: Employee;

  // @ManyToMany(() => Facility, (facility) => facility.PatientStory)
  // @JoinTable({name:'patient_story_owners', joinColumn:{name:'patient_story_id'}})
  // facility: Facility[]

 

  @OneToMany(() => Categorizable, (categorizable) => categorizable.blog)
  categorizable: Categorizable[];

  @OneToMany(() => Taggable, (taggable) => taggable.blog)
  taggable: Taggable[];

  @OneToOne(() => Slug, (slug) => slug.patientStory)
  slug: Slug;
  
  @OneToMany(
    () => PatientStoryOwner,
    (patientStory) => patientStory.patient_stories
  )
  patient_story_owners: PatientStoryOwner;
}
