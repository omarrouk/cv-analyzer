import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, NoFilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { uploadOptions } from '../upload/upload.config';
import { AnalysisService } from './analysis.service';
import { CreateAnalysisDto } from './dto/create-analysis.dto';
import { MAX_SAVED_CV_LENGTH } from './cv-cache.service';
import { ReuseAnalysisDto } from './dto/reuse-analysis.dto';

@Controller('api/analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(FileInterceptor('cv_file', uploadOptions))
  create(@UploadedFile() cvFile: Express.Multer.File | undefined, @Body() body: CreateAnalysisDto) {
    return this.analysisService.create(cvFile, body.jd_text);
  }

  @Post('cv')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('cv_file', uploadOptions))
  prepareCv(@UploadedFile() cvFile: Express.Multer.File | undefined) {
    return this.analysisService.prepareCv(cvFile);
  }

  @Post('saved-cv')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(NoFilesInterceptor({ limits: { fields: 2, fieldSize: MAX_SAVED_CV_LENGTH, parts: 3 } }))
  reuse(@Body() body: ReuseAnalysisDto) {
    return this.analysisService.reuse(body.saved_cv, body.jd_text);
  }

  @Get(':sessionId')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  findOne(@Param('sessionId') sessionId: string) {
    return this.analysisService.findOne(sessionId);
  }
}
