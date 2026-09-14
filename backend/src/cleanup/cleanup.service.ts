import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';

@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);

  constructor(private readonly dataSource: DataSource) {}

  // Production schedule: run at :00 and :30.
  @Cron('0 */30 * * * *')
  async purgeExpiredSessions(): Promise<void> {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const result = await this.dataSource.query(
          'DELETE FROM analysis_sessions WHERE expires_at < NOW()',
        );
        const deletedCount = typeof result[1] === 'number' ? result[1] : 0;
        this.logger.log(`Cleanup: purged ${deletedCount} expired session(s).`);
        return;
      } catch (error) {
        if (attempt === 1) {
          this.logger.warn(`Cleanup query failed; retrying once. ${this.describeError(error)}`);
          await new Promise((resolve) => setTimeout(resolve, 3000));
          continue;
        }

        this.logger.error(`Cleanup query failed after retry. ${this.describeError(error)}`);
      }
    }
  }

  private describeError(error: unknown): string {
    if (error instanceof AggregateError) {
      return error.errors
        .map((nestedError) => (nestedError instanceof Error ? nestedError.message : String(nestedError)))
        .join(' | ');
    }

    return error instanceof Error ? error.message : String(error);
  }
}
