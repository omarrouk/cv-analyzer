import { BadRequestException, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import pdf = require('pdf-parse');

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);

  async extractText(buffer: Buffer): Promise<string> {
    try {
      const { text } = await pdf(buffer);
      const normalizedText = text
        .replace(/\0/g, '')
        .replace(/\r\n?/g, '\n')
        .replace(/[^\S\n]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!normalizedText) {
        throw new UnprocessableEntityException(
          'This PDF has no extractable text. Please upload a text-based PDF.',
        );
      }

      return normalizedText;
    } catch (error: unknown) {
      if (error instanceof UnprocessableEntityException) throw error;
      this.logger.warn(
        `PDF parsing failed: ${error instanceof Error ? error.message : 'Unknown parser error'}`,
      );
      throw new BadRequestException('The uploaded file could not be read as a PDF.');
    }
  }
}
