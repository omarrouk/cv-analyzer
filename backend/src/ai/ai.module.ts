import { Module } from '@nestjs/common';
import { EmbeddingService } from './embedding.service';
import { GeminiService } from './gemini.service';

@Module({ providers: [EmbeddingService, GeminiService], exports: [EmbeddingService, GeminiService] })
export class AiModule {}
