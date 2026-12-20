import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RfpFieldMappingConfig } from '../entities/rfp-field-mapping-config.entity';
import { FieldMapping, LEAD_FIELDS } from './lead-fields';
import { datesIn } from './value-evidence';

@Injectable()
export class FieldMappingService {
  constructor(
    @InjectRepository(RfpFieldMappingConfig)
    private readonly mappingRepo: Repository<RfpFieldMappingConfig>,
  ) {}

  /** Tender fields from the database plus the lead fields; a database row with the same key wins. */
  async listActiveMappings(): Promise<FieldMapping[]> {
    const rows = await this.mappingRepo.find({ order: { fieldKey: 'ASC' } });
    const known = new Set(rows.map((row) => row.fieldKey));
    return [...rows.filter((row) => row.active), ...LEAD_FIELDS.filter((field) => !known.has(field.fieldKey))];
  }

  validateValueForType(
    dataType: string,
    value: string,
  ): { valid: boolean; normalized?: string; reason?: string } {
    const trimmed = value.trim();
    if (!trimmed) {
      return { valid: false, reason: 'EMPTY_VALUE' };
    }
    switch (dataType) {
      case 'boolean': {
        const lower = trimmed.toLowerCase();
        if (['yes', 'true', 'required', '1'].includes(lower)) {
          return { valid: true, normalized: 'true' };
        }
        if (['no', 'false', 'not required', '0'].includes(lower)) {
          return { valid: true, normalized: 'false' };
        }
        return { valid: false, reason: 'INVALID_BOOLEAN' };
      }
      case 'number': {
        const num = Number(trimmed.replace(/,/g, ''));
        if (!Number.isFinite(num)) {
          return { valid: false, reason: 'INVALID_NUMBER' };
        }
        return { valid: true, normalized: String(num) };
      }
      case 'date': {
        // the written day, not a moment in the server's time zone (that could be saved as the day before)
        const days = [...datesIn(trimmed)];
        const parsed = Date.parse(days.length === 1 ? days[0] : trimmed);
        if (Number.isNaN(parsed)) {
          return { valid: false, reason: 'INVALID_DATE' };
        }
        return { valid: true, normalized: new Date(parsed).toISOString() };
      }
      default:
        return { valid: true, normalized: trimmed };
    }
  }
}