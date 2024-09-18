import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity({ name: "answer_reactions" })
export class AnswerReactions {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  answer_id!: number;

  @Column()
  user_id!: number;

  @Column()
  user_type!: string;

  @Column()
  reaction_type!: string;

  @CreateDateColumn()
  created_at!: Date;
}
