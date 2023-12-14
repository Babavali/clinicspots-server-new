import {
    Entity,
    PrimaryColumn,
    Column,
    CreateDateColumn,
    DeleteDateColumn,
    UpdateDateColumn,
} from "typeorm";

@Entity({ name: "doctor_widget_keys" })
export class DoctorWidgetKeys {
    @PrimaryColumn()
    id!: number;

    @Column()
    doctor_id!: number;

    @Column()
    key: string;

    @Column()
    is_active!: number;

    @CreateDateColumn()
    created_at!: Date;

    @UpdateDateColumn()
    updated_at!: Date;

    @DeleteDateColumn()
    deleted_at!: Date;
}