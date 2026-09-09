import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';

export const uploadOptions = {
  storage: memoryStorage(),
  limits: { fileSize: Number(process.env.MAX_FILE_SIZE_MB ?? 5) * 1024 * 1024 },
  fileFilter: (_request: unknown, file: Express.Multer.File, callback: (error: Error | null, acceptFile: boolean) => void) => {
    const isPdf = file.mimetype === 'application/pdf' && file.originalname.toLowerCase().endsWith('.pdf');
    callback(isPdf ? null : new BadRequestException('Only PDF files are accepted'), isPdf);
  },
};
