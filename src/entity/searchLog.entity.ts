import {
    Entity,
    PrimaryColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from "typeorm";

@Entity({ name: "search_logs" })
export class SearchLogs {
    @PrimaryColumn()
    id!: number;

    @Column()
    search_string!: string;

    @Column()
    search_type!: string;

    @CreateDateColumn()
    created_at!: Date;

    @UpdateDateColumn()
    updated_at!: Date;

}
