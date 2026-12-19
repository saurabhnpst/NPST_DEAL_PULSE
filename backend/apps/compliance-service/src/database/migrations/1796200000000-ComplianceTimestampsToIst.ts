import { MigrationInterface, QueryRunner } from 'typeorm';

/** Every table whose created_at / updated_at are filled in by MySQL's own clock. */
const TABLES = [
  'compliance_frameworks',
  'compliance_requirements',
  'compliance_configurations',
  'compliance_assessments',
  'compliance_assessment_lines',
  'compliance_assessment_reviews',
  'compliance_assessment_signoffs',
  'compliance_evidence_references',
] as const;

/** India Standard Time is UTC+05:30. */
const IST_OFFSET_MINUTES = 330;

/**
 * Converts compliance created_at / updated_at to IST, the time the other services' databases hold.
 *
 * MySQL fills these two columns using the server's clock. On a server running in UTC they are 5 h 30 min
 * behind; on a server already in IST (the local setup) there is nothing to convert and no row is touched.
 * started_at, completed_at, submitted_at and signed_off_at are written by the service itself in local time,
 * so they are left alone. Data only: no column, default or index changes.
 *
 * Written on 2026-12-19 to replace a migration of this name that was recorded on the former shared database
 * but missing from the code. The original was never seen; this follows its name and the data.
 */
export class ComplianceTimestampsToIst1796200000000 implements MigrationInterface {
  name = 'ComplianceTimestampsToIst1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.shift(queryRunner, 1);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.shift(queryRunner, -1);
  }

  private async shift(queryRunner: QueryRunner, direction: 1 | -1): Promise<void> {
    const minutes = (IST_OFFSET_MINUTES - (await this.serverOffsetMinutes(queryRunner))) * direction;
    if (minutes === 0) return;
    for (const table of TABLES) {
      // both columns are set together, so MySQL does not stamp updated_at with the current time
      await queryRunner.query(
        `UPDATE \`${table}\` SET \`created_at\` = \`created_at\` + INTERVAL ? MINUTE, \`updated_at\` = \`updated_at\` + INTERVAL ? MINUTE`,
        [minutes, minutes],
      );
    }
  }

  /** How far the database clock is ahead of UTC (0 on a UTC server, 330 in India). */
  private async serverOffsetMinutes(queryRunner: QueryRunner): Promise<number> {
    const rows = (await queryRunner.query(
      'SELECT ROUND(TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) / 60) AS offsetMinutes',
    )) as { offsetMinutes: string | number }[];
    const offset = Number(rows[0]?.offsetMinutes);
    if (!Number.isInteger(offset)) throw new Error('Could not read the database time zone');
    return offset;
  }
}
