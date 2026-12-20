import { mapExtractedFieldsToUi } from '../mappers/rfpExtractionMapper.js';
import type { ExtractedField } from './aiReview.ts';

export interface LeadRfp {
  id: string;
  title?: string | null;
  synopsisStatus?: string | null;
  opportunityId?: string | null;
  createdAt?: string;
}
type Values = Record<string, unknown>;

const isSet = (value: unknown) => value != null && value !== '' && value !== '—';

/** The RFP uploaded for the lead that has no synopsis yet; the newest one when there are more. */
export function rfpWithoutSynopsis(rfps: LeadRfp[]): LeadRfp | null {
  const open = rfps.filter((r) => !r.synopsisStatus && !r.opportunityId);
  return open.sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0] ?? null;
}

/** All products on the lead, as the synopsis lists them. */
export function leadProducts(lead: Values): string {
  const names = [lead.productTsp, lead.productTsp2, lead.productTsp3, lead.productTsp4].filter(isSet).map(String);
  return [...new Set(names)].join(', ');
}

/** The new synopsis continues the lead's own RFP record, with the values found in the RFP. Values the RFP lacks keep the draft's. */
export function draftFromRfp(draft: Values, rfp: LeadRfp, fields: ExtractedField[]): Values {
  const { values, tags } = mapExtractedFieldsToUi(fields, 'synopsis') as { values: Values; tags: Values };
  const keepLead = { account: draft.account, products: draft.products }; // Sales confirmed these on the lead
  const confirmed = Object.fromEntries(Object.entries(keepLead).filter(([, v]) => isSet(v)));
  return { ...draft, ...values, ...confirmed, id: rfp.id, ...(fields.length ? { aiTags: tags, rfpFile: rfp.title ?? undefined } : {}) };
}
