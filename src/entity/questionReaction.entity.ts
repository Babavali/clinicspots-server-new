import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity({ name: "question_reactions" })
export class QuestionReactions {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  question_id!: number;

  @Column()
  user_id!: number;

  @Column()
  user_type!: string;

  @Column()
  reaction_type!: string;

  @CreateDateColumn()
  created_at!: Date;
}
