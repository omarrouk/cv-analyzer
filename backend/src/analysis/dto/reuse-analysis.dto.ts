import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_SAVED_CV_LENGTH } from '../cv-cache.service';
import { CreateAnalysisDto } from './create-analysis.dto';

export class ReuseAnalysisDto extends CreateAnalysisDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_SAVED_CV_LENGTH)
  saved_cv!: string;
}
