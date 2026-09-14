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
    const result = await this.dataSource.query(
      'DELETE FROM analysis_sessions WHERE expires_at < NOW()',
    );
    const deletedCount = typeof result[1] === 'number' ? result[1] : 0;
    this.logger.log(`Cleanup: purged ${deletedCount} expired session(s).`);
  }
}
