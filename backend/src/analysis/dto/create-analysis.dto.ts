import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateAnalysisDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(7000)
  jd_text!: string;
}
