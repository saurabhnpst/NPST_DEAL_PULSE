import { ConflictException } from '@nestjs/common';
import { Opportunity } from '../entities/opportunity.entity';
import { ExpectedListsDto } from './dto/expected-lists.dto';

/** Lists the portal saves as a whole: saving an older copy would silently replace newer entries. */
const LISTS = [
  ['stageTasks', 'tasks'],
  ['dealTeam', 'deal team'],
  ['reviews', 'proposal reviews'],
] as const;

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(obj).sort().map((k) => [k, sortKeys(obj[k])]));
  }
  return value;
}

/** Same text whatever the key order (MySQL JSON columns reorder keys); a missing list counts as empty. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value ?? []));
}

/**
 * Optimistic check: `expected` holds each list as the caller last loaded it. If the stored list
 * differs, someone else saved first, so the update is refused instead of overwriting their entries.
 */
export function assertListsUnchanged(entity: Opportunity, expected?: ExpectedListsDto): void {
  if (!expected) return;
  const stale = LISTS.filter(
    ([key]) => expected[key] !== undefined && canonicalJson(entity[key]) !== canonicalJson(expected[key]),
  );
  if (stale.length) {
    const what = stale.map(([, label]) => label).join(', ');
    throw new ConflictException(`The ${what} changed since this page was loaded. Reload the opportunity and try again.`);
  }
}
