import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { uploadOptions } from '../upload/upload.config';
import { AnalysisService } from './analysis.service';
import { CreateAnalysisDto } from './dto/create-analysis.dto';

@Controller('api/analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(FileInterceptor('cv_file', uploadOptions))
  create(@UploadedFile() cvFile: Express.Multer.File | undefined, @Body() body: CreateAnalysisDto) {
    return this.analysisService.create(cvFile, body.jd_text);
  }

  @Get(':sessionId')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  findOne(@Param('sessionId') sessionId: string) {
    return this.analysisService.findOne(sessionId);
  }
}
