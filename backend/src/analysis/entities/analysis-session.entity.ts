import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum AnalysisStatus {
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity({ name: 'analysis_sessions' })
export class AnalysisSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 20, default: AnalysisStatus.PROCESSING })
  status!: AnalysisStatus;

  @Column({ name: 'cv_text', type: 'text', nullable: true })
  cvText!: string | null;

  @Column({ name: 'jd_text', type: 'text', nullable: true })
  jdText!: string | null;

  // Vector columns are updated by the Phase 2 raw pgvector query.
  @Column({ name: 'similarity_score', type: 'float', nullable: true })
  similarityScore!: number | null;

  @Column({ type: 'jsonb', nullable: true })
  result!: Record<string, unknown> | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'expires_at', type: 'timestamptz', default: () => "NOW() + INTERVAL '3 hours'" })
  expiresAt!: Date;
}
