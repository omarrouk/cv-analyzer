import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';

export const EMBEDDING_MODEL = 'gemini-embedding-001';
export const EMBEDDING_DIMENSIONS = 768;

@Injectable()
export class EmbeddingService {
  private readonly maxCharacters = 6000;

  constructor(private readonly config: ConfigService) {}

  async embedText(text: string): Promise<number[]> {
    const input = text.replace(/\0/g, '').trim().slice(0, this.maxCharacters);
    if (!input) throw new Error('Cannot embed empty text.');

    return this.withRateLimitRetry(async () => {
      const apiKey = this.config.get<string>('GEMINI_API_KEY');
      if (!apiKey || apiKey === 'replace_me') {
        throw new ServiceUnavailableException('AI service is not configured.');
      }

      const client = new GoogleGenAI({ apiKey });
      const response = await client.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: input,
        config: {
          taskType: 'SEMANTIC_SIMILARITY',
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      });

      const values = response.embeddings?.[0]?.values ?? [];
      if (values.length !== EMBEDDING_DIMENSIONS || values.some((value) => !Number.isFinite(value))) {
        throw new Error('Gemini returned an invalid embedding.');
      }

      return values;
    });
  }

  private async withRateLimitRetry<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (!this.isRateLimited(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 5000));
      return operation();
    }
  }

  private isRateLimited(error: unknown): boolean {
    const candidate = error as { status?: number; message?: string };
    return candidate?.status === 429 || candidate?.message?.includes('429') === true;
  }
}
