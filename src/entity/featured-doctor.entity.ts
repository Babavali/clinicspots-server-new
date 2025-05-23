import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity('featured_doctors')
export class FeaturedDoctor {
  @PrimaryColumn({ name: 'doctor_id' })
  doctorId: number;

  @Column()
  position: number;

  @Column({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;
}