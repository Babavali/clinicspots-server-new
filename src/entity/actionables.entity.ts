import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
@Entity({
  name: "actionables",
})
export class Actionables {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  entity_id!: number;

  @Column()
  entity_type!: string;

  @Column()
  location_id!: number;

  @Column()
  location_type!: string;

  @Column()
  url!: string;

  @Column()
  button_type!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
