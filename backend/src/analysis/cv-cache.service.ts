import { BadRequestException, Injectable, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MAX_PAYLOAD_BYTES = 192 * 1024;
const CONTEXT = Buffer.from('cv-analyzer:saved-cv');
export const MAX_SAVED_CV_LENGTH = Math.ceil((1 + IV_BYTES + TAG_BYTES + MAX_PAYLOAD_BYTES) * 4 / 3);

export type SavedCv = { text: string; embedding: number[]; model: string };

@Injectable()
export class CvCacheService {
  constructor(private readonly config: ConfigService) {}

  assertConfigured(): void {
    this.key();
  }

  assertTextSize(text: string): void {
    if (Buffer.byteLength(JSON.stringify(text)) > 80 * 1024) {
      throw new BadRequestException('This CV contains too much text to remember. Choose a shorter PDF.');
    }
  }

  seal(cv: SavedCv): string {
    const key = this.key();
    const plaintext = Buffer.from(JSON.stringify(cv));
    if (plaintext.length > MAX_PAYLOAD_BYTES) {
      throw new BadRequestException('This CV contains too much text to remember. Choose a shorter PDF.');
    }
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(CONTEXT);
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), encrypted]).toString('base64url');
  }

  open(token: string): SavedCv {
    const key = this.key();
    try {
      if (token.length > MAX_SAVED_CV_LENGTH || !/^[\w-]+$/.test(token)) throw new Error();
      const data = Buffer.from(token, 'base64url');
      const ivEnd = 1 + IV_BYTES;
      const tagEnd = ivEnd + TAG_BYTES;
      if (data.length <= tagEnd || data.length > tagEnd + MAX_PAYLOAD_BYTES || data[0] !== VERSION || data.toString('base64url') !== token) throw new Error();
      const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(1, ivEnd));
      decipher.setAAD(CONTEXT);
      decipher.setAuthTag(data.subarray(ivEnd, tagEnd));
      const decoded: unknown = JSON.parse(Buffer.concat([decipher.update(data.subarray(tagEnd)), decipher.final()]).toString('utf8'));
      if (!decoded || typeof decoded !== 'object' || !('text' in decoded) || typeof decoded.text !== 'string' || !decoded.text.trim()
        || !('model' in decoded) || typeof decoded.model !== 'string' || !('embedding' in decoded) || !Array.isArray(decoded.embedding)
        || !decoded.embedding.length || decoded.embedding.length > 4096 || !decoded.embedding.every((value: unknown) => typeof value === 'number' && Number.isFinite(value))) throw new Error();
      return { text: decoded.text, embedding: decoded.embedding, model: decoded.model };
    } catch {
      throw new UnprocessableEntityException('The saved CV could not be read. Please choose a PDF to replace it.');
    }
  }

  private key(): Buffer {
    const value = this.config.get<string>('CV_CACHE_KEY')?.trim();
    if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) {
      throw new ServiceUnavailableException('Remembering CVs is temporarily unavailable.');
    }
    return Buffer.from(value, 'hex');
  }
}
