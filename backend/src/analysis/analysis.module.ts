import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { PdfModule } from '../pdf/pdf.module';
import { AnalysisController } from './analysis.controller';
import { AnalysisService } from './analysis.service';
import { CvCacheService } from './cv-cache.service';
import { AnalysisSession } from './entities/analysis-session.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AnalysisSession]), PdfModule, AiModule],
  controllers: [AnalysisController],
  providers: [AnalysisService, CvCacheService],
})
export class AnalysisModule {}
