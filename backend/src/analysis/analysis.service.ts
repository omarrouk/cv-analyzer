import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { EmbeddingService } from '../ai/embedding.service';
import { GeminiService } from '../ai/gemini.service';
import { PdfService } from '../pdf/pdf.service';
import { AnalysisSession, AnalysisStatus } from './entities/analysis-session.entity';

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    @InjectRepository(AnalysisSession) private readonly sessions: Repository<AnalysisSession>,
    private readonly pdfService: PdfService,
    private readonly embeddingService: EmbeddingService,
    private readonly geminiService: GeminiService,
    private readonly dataSource: DataSource,
  ) {}

  async create(cvFile: Express.Multer.File | undefined, jdText: string) {
    if (!cvFile) throw new BadRequestException('A PDF CV file is required.');

    const cvText = await this.pdfService.extractText(cvFile.buffer);
    const session = await this.sessions.save(
      this.sessions.create({ status: AnalysisStatus.PROCESSING, cvText, jdText: jdText.trim() }),
    );

    void this.processAsync(session.id).catch((error: unknown) => {
      this.logger.error(`Background processing failed for ${session.id}`, error);
    });

    return { sessionId: session.id, status: session.status, estimatedSeconds: 10 };
  }

  async findOne(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.expiresAt <= new Date()) {
      throw new NotFoundException('Session not found or has expired.');
    }

    if (session.status === AnalysisStatus.FAILED) {
      return { sessionId: session.id, status: session.status, error: session.errorMessage };
    }

    return {
      sessionId: session.id,
      status: session.status,
      ...(session.status === AnalysisStatus.COMPLETED ? { result: session.result } : {}),
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  private async processAsync(sessionId: string): Promise<void> {
    try {
      const session = await this.sessions.findOne({ where: { id: sessionId } });
      if (!session || session.status !== AnalysisStatus.PROCESSING) return;

      const [cvEmbedding, jdEmbedding] = await Promise.all([
        this.embeddingService.embedText(session.cvText ?? ''),
        this.embeddingService.embedText(session.jdText ?? ''),
      ]);

      await this.dataSource.query(
        `UPDATE analysis_sessions
         SET cv_embedding = $1::vector, jd_embedding = $2::vector
         WHERE id = $3`,
        [this.toVectorLiteral(cvEmbedding), this.toVectorLiteral(jdEmbedding), session.id],
      );

      const queryResult = await this.dataSource.query(
        `UPDATE analysis_sessions
         SET similarity_score = 1 - (cv_embedding <=> jd_embedding)
         WHERE id = $1
         RETURNING similarity_score`,
        [session.id],
      );

      const rows = Array.isArray(queryResult[0]) ? queryResult[0] : queryResult;
      const similarityScore = rows[0]?.similarity_score;
      if (typeof similarityScore !== 'number' || !Number.isFinite(similarityScore)) {
        throw new Error('pgvector did not return a valid similarity score.');
      }

      this.logger.debug(`Similarity for ${session.id}: ${similarityScore}`);
      const analysisResult = await this.geminiService.analyzeCV(
        session.cvText ?? '',
        session.jdText ?? '',
        similarityScore,
      );

      await this.sessions.update(session.id, {
        status: AnalysisStatus.COMPLETED,
        result: { ...analysisResult, similarityScore },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown analysis processing error.';
      const clientMessage = this.isRateLimited(error)
        ? 'AI service temporarily unavailable, try again in a minute.'
        : 'The AI analysis could not be completed. Please try again later.';
      await this.sessions.update(sessionId, {
        status: AnalysisStatus.FAILED,
        errorMessage: clientMessage,
      });
      this.logger.error(`Analysis processing failed for ${sessionId}: ${message}`);
    }
  }

  private toVectorLiteral(values: number[]): string {
    return `[${values.join(',')}]`;
  }

  private isRateLimited(error: unknown): boolean {
    const candidate = error as { status?: number; message?: string };
    return candidate?.status === 429 || candidate?.message?.includes('429') === true;
  }
}
