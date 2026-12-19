import { parseDateOnlyToInput } from '../lib/istDateTime.js';

/** Map backend `portalTarget` paths to UI field keys. */
const PORTAL_TO_UI = {
  'rfp.referenceNumber': { lead: null, synopsis: 'rfpRef' },
  'rfp.issuerName': { lead: 'company', synopsis: 'account' },
  'rfp.portal': { lead: 'leadSource', synopsis: null },
  'rfp.products': { lead: 'productTsp', synopsis: 'products' },
  'rfp.submissionDeadline': { lead: null, synopsis: 'submission' },
  'rfp.preBidMeetingAt': { lead: null, synopsis: 'preBid' },
  'rfp.emdDetails': { lead: null, synopsis: 'emdAmount' },
  'rfp.pbgDetails': { lead: null, synopsis: 'pbg' }, // synopsis select expects "Yes · %" or "No"
  'rfp.scopeNotes': { lead: null, synopsis: 'scope' },
  'rfp.eligibilityNotes': { lead: null, synopsis: 'eligibility' },
};

function normalizeValue(field, uiKey) {
  const raw = field.extractedValue ?? field.correctedValue ?? '';
  if (!raw) return '';
  if (field.dataType === 'date' || uiKey === 'preBid' || uiKey === 'submission') {
    return parseDateOnlyToInput(raw);
  }
  return String(raw).trim();
}

function extractionProvenance(metadata) {
  const provider = metadata?.provider;
  if (typeof provider === 'string' && provider.startsWith('rule-based')) return 'rules';
  if (typeof provider === 'string' && provider.includes('llm')) return 'ai';
  return 'extracted';
}

function synopsisExtras(values) {
  if (values.submission && !values.due) values.due = values.submission;
  if (values.emdAmount && !values.emd) values.emd = 'Yes';
  if (values.pbg && !String(values.pbg).startsWith('Yes') && !String(values.pbg).startsWith('No')) {
    values.pbg = `Yes · ${values.pbg}`;
  }
  return values;
}

/**
 * Build `{ values, tags }` for RfpExtract `onApply`, using only API-returned fields.
 * Tags: `{ page: n }` when evidence exists, else omitted; unmapped active fields → `missing` only when listed in targets.
 */
export function mapExtractedFieldsToUi(apiFields, part) {
  const values = {};
  const tags = {};
  const byPortal = new Map();

  for (const field of apiFields || []) {
    if (field.portalTarget) byPortal.set(field.portalTarget, field);
    const map = PORTAL_TO_UI[field.portalTarget];
    const uiKey = map?.[part];
    if (!uiKey) continue;
    let v = normalizeValue(field, uiKey);
    if (uiKey === 'pbg' && v && !v.startsWith('Yes') && !v.startsWith('No')) {
      v = v.includes('%') ? `Yes · ${v.replace(/^Yes\s*·?\s*/i, '')}` : `Yes · ${v}`;
    }
    if (v) values[uiKey] = v;
    if (field.pageNumber != null && v) {
      tags[uiKey] = {
        page: field.pageNumber,
        excerpt: field.sourceExcerpt || undefined,
        source: extractionProvenance(field.metadata),
      };
    } else if (v) {
      tags[uiKey] = { source: extractionProvenance(field.metadata) };
    }
  }

  if (part === 'synopsis') {
    synopsisExtras(values);
    if (values.submission) {
      tags.due = tags.submission || (values.due ? 'filled' : undefined);
      if (!values.due) values.due = values.submission;
    }
    const synopsisKeys = [
      'name', 'rfpRef', 'dealSize', 'products', 'preBid', 'submission', 'bidOpening',
      'emd', 'emdAmount', 'pbg', 'eligibility', 'scope', 'context', 'risks',
    ];
    for (const k of synopsisKeys) {
      if (values[k] && !tags[k]) tags[k] = 'filled';
      if (!values[k] && ['dealSize', 'context', 'risks', 'bidOpening'].includes(k)) {
        tags[k] = 'missing';
      }
    }
  }

  if (part === 'lead') {
    for (const [, map] of Object.entries(PORTAL_TO_UI)) {
      const uiKey = map.lead;
      if (!uiKey) continue;
      if (!values[uiKey]) tags[uiKey] = 'missing';
    }
  }

  return { values, tags, fields: apiFields };
}

/** Resolve current UI form value for a backend extracted field (confirm flow). */
export function uiValueForExtractedField(field, part, formValues) {
  const uiKey = PORTAL_TO_UI[field.portalTarget]?.[part];
  if (!uiKey || !formValues) return null;
  let v = formValues[uiKey];
  if (v == null || v === '') return null;
  if (uiKey === 'submission' || uiKey === 'preBid') v = parseDateOnlyToInput(v);
  if (uiKey === 'emdAmount') return String(v);
  if (uiKey === 'pbg') return String(v);
  return String(v).trim();
}

export { PORTAL_TO_UI };