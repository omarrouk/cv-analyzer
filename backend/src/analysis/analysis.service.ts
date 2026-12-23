import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, EmbeddingService } from '../ai/embedding.service';
import { GeminiService, type GeminiReportStage } from '../ai/gemini.service';
import { PdfService } from '../pdf/pdf.service';
import { CvCacheService } from './cv-cache.service';
import { cosineSimilarity } from './cosine-similarity';
import { AnalysisSession, AnalysisStatus } from './entities/analysis-session.entity';

type AnalysisStage = 'embedding' | 'similarity' | GeminiReportStage | 'result_save' | 'failure_save';

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    @InjectRepository(AnalysisSession) private readonly sessions: Repository<AnalysisSession>,
    private readonly pdfService: PdfService,
    private readonly embeddingService: EmbeddingService,
    private readonly geminiService: GeminiService,
    private readonly cvCache: CvCacheService,
  ) {}

  async create(cvFile: Express.Multer.File | undefined, jdText: string) {
    return this.start(await this.extractCv(cvFile), jdText);
  }

  async prepareCv(cvFile: Express.Multer.File | undefined) {
    this.cvCache.assertConfigured();
    const text = await this.extractCv(cvFile);
    this.cvCache.assertTextSize(text);
    const embedding = await this.embedCvForReuse(text);
    return { savedCv: this.cvCache.seal({ text, embedding, model: EMBEDDING_MODEL }) };
  }

  async reuse(savedCv: string, jdText: string) {
    const cv = this.cvCache.open(savedCv);
    if (cv.model === EMBEDDING_MODEL && cv.embedding.length === EMBEDDING_DIMENSIONS) {
      return this.start(cv.text, jdText, cv.embedding);
    }
    const embedding = await this.embedCvForReuse(cv.text);
    const refreshedSavedCv = this.cvCache.seal({ text: cv.text, embedding, model: EMBEDDING_MODEL });
    const analysis = await this.start(cv.text, jdText, embedding);
    return { ...analysis, refreshedSavedCv };
  }

  private async extractCv(cvFile: Express.Multer.File | undefined) {
    if (!cvFile) throw new BadRequestException('A PDF CV file is required.');
    return this.pdfService.extractText(cvFile.buffer);
  }

  private async embedCvForReuse(text: string) {
    try {
      return await this.embeddingService.embedText(text);
    } catch {
      throw new ServiceUnavailableException('Could not prepare the CV right now. Please try again.');
    }
  }

  private async start(cvText: string, jdText: string, cvEmbedding?: number[]) {
    const job = jdText.trim();
    if (!job) throw new BadRequestException('A job description is required.');
    const session = await this.sessions.save(
      this.sessions.create({ status: AnalysisStatus.PROCESSING }),
    );

    void this.processAsync(session.id, cvText, job, cvEmbedding).catch(() => {
      this.logger.error('Unexpected background analysis failure');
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

  private async processAsync(sessionId: string, cvText: string, jdText: string, existingCvEmbedding?: number[]): Promise<void> {
    let stage: AnalysisStage = 'embedding';
    let stageStarted = performance.now();
    const enterStage = (next: AnalysisStage) => {
      stage = next;
      stageStarted = performance.now();
    };
    const logFailure = (error: unknown) => {
      const elapsedMs = Math.round(performance.now() - stageStarted);
      const category = this.failureCategory(stage, error);
      this.logger.error(`Analysis processing failed: stage=${stage} elapsedMs=${elapsedMs} category=${category}`);
    };

    try {
      const [cvEmbedding, jdEmbedding] = await Promise.all([
        existingCvEmbedding ?? this.embeddingService.embedText(cvText),
        this.embeddingService.embedText(jdText),
      ]);
      enterStage('similarity');
      const similarityScore = cosineSimilarity(cvEmbedding, jdEmbedding);
      enterStage('report_generation');
      const analysisResult = await this.geminiService.analyzeCV(cvText, jdText, similarityScore, enterStage);

      enterStage('result_save');
      await this.sessions.update(sessionId, {
        status: AnalysisStatus.COMPLETED,
        result: { ...analysisResult, similarityScore },
      });
    } catch (error) {
      logFailure(error);
      const clientMessage = this.isRateLimited(error)
        ? 'AI service temporarily unavailable, try again in a minute.'
        : 'The AI analysis could not be completed. Please try again later.';
      enterStage('failure_save');
      try {
        await this.sessions.update(sessionId, {
          status: AnalysisStatus.FAILED,
          errorMessage: clientMessage,
        });
      } catch (saveError) {
        logFailure(saveError);
      }
    }
  }

  private failureCategory(stage: AnalysisStage, error: unknown): string {
    if (stage === 'result_save' || stage === 'failure_save') return 'database_write_error';
    if (stage === 'report_validation') return 'invalid_report';
    if (stage === 'similarity') return 'calculation_error';

    const candidate = error as { status?: unknown; error?: { code?: unknown }; name?: unknown; cause?: { code?: unknown } } | null;
    const status = candidate?.status ?? candidate?.error?.code;
    if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 599) {
      return `upstream_http_${status}`;
    }
    const causeCode = candidate?.cause?.code;
    if (
      candidate?.name === 'TimeoutError' ||
      causeCode === 'UND_ERR_CONNECT_TIMEOUT' ||
      causeCode === 'UND_ERR_HEADERS_TIMEOUT' ||
      causeCode === 'UND_ERR_BODY_TIMEOUT'
    ) {
      return 'upstream_timeout';
    }
    return 'unexpected_error';
  }

  private isRateLimited(error: unknown): boolean {
    const candidate = error as { status?: number; message?: string };
    return candidate?.status === 429 || candidate?.message?.includes('429') === true;
  }
}
