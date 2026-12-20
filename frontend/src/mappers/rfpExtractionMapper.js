import { parseDateOnlyToInput } from '../lib/istDateTime.js';
import { needsReview } from '../lib/aiReview.ts';
import { leadFormText, leadParts, leadValues, NEEDED_FOR_LEAD } from '../lib/leadFromRfp.ts';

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
  // the contact details belong to the lead only
  'lead.contactName': { lead: 'firstName', synopsis: null },
  'lead.designation': { lead: 'designation', synopsis: null },
  'lead.email': { lead: 'email', synopsis: null },
  'lead.phone': { lead: 'phone', synopsis: null },
  'lead.mobile': { lead: 'mobile', synopsis: null },
  'lead.website': { lead: 'website', synopsis: null },
  'lead.city': { lead: 'city', synopsis: null },
  'lead.state': { lead: 'state', synopsis: null },
  'lead.zip': { lead: 'zip', synopsis: null },
  'lead.street': { lead: 'street', synopsis: null },
  'lead.timeline': { lead: 'timeline', synopsis: null },
  'lead.currentVolume': { lead: 'currentVolume', synopsis: null },
  'lead.spocName': { lead: 'spocFirstName', synopsis: null },
  'lead.spocDesignation': { lead: 'spocDesignation', synopsis: null },
  'lead.spocEmail': { lead: 'spocEmail', synopsis: null },
  'lead.spocPhone': { lead: 'spocPhone', synopsis: null },
};

function normalizeValue(field, uiKey) {
  if (field.reviewStatus === 'rejected') return ''; // cleared by Sales
  const raw = field.correctedValue ?? field.extractedValue ?? '';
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
    if (!v) continue;
    const filled = part === 'lead' ? leadValues(uiKey, v) : { [uiKey]: v };
    Object.assign(values, filled);
    const source = extractionProvenance(field.metadata);
    const tag = field.pageNumber != null ? { page: field.pageNumber, excerpt: field.sourceExcerpt || undefined, source } : { source };
    for (const key of Object.keys(filled)) tags[key] = tag;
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
    for (const uiKey of NEEDED_FOR_LEAD) if (!values[uiKey]) tags[uiKey] = 'missing';
  }

  return { values, tags, fields: apiFields };
}

/** Resolve current UI form value for a backend extracted field (confirm flow). */
export function uiValueForExtractedField(field, part, formValues) {
  const uiKey = PORTAL_TO_UI[field.portalTarget]?.[part];
  if (!uiKey || !formValues) return null;
  if (part === 'lead') return leadFormText(uiKey, formValues) || null;
  let v = formValues[uiKey];
  if (v == null || v === '') return null;
  if (uiKey === 'submission' || uiKey === 'preBid') v = parseDateOnlyToInput(v);
  if (uiKey === 'emdAmount') return String(v);
  if (uiKey === 'pbg') return String(v);
  return String(v).trim();
}

/** AI-filled fields still waiting for Sales: those the lead form shows, or all of them for the synopsis. */
export function pendingAiFields(fields, part) {
  return reviewFields(fields, part).filter(needsReview);
}

export function reviewFields(fields, part) {
  return (fields || []).filter((f) => part === 'synopsis' || PORTAL_TO_UI[f.portalTarget]?.[part]);
}

/** The value as the form shows it right after extraction. */
function filledValues(field, part) {
  return mapExtractedFieldsToUi([field], part).values;
}

/** What the form holds for the field now; fields the form does not show keep the extracted value. */
export function formValueFor(field, part, formValues) {
  const uiKey = PORTAL_TO_UI[field.portalTarget]?.[part];
  if (uiKey) return uiValueForExtractedField(field, part, formValues) ?? '';
  return field.reviewStatus === 'rejected' ? '' : normalizeValue(field, null);
}

/** True while the form still holds what was extracted. */
function isUnchanged(field, part, formValues) {
  const uiKey = PORTAL_TO_UI[field.portalTarget]?.[part];
  const filled = filledValues({ ...field, reviewStatus: 'draft' }, part);
  if (part !== 'lead') return formValueFor(field, part, formValues) === filled[uiKey];
  return leadParts(uiKey).every((key) => (formValues[key] === '—' ? '' : formValues[key] || '') === (filled[key] || ''));
}

/** Review request for "Accept": a value edited on the form is recorded as a correction. */
export function reviewDecision(field, part, formValues) {
  const uiKey = PORTAL_TO_UI[field.portalTarget]?.[part];
  if (!uiKey || isUnchanged(field, part, formValues)) return { action: 'accepted' };
  return { action: 'corrected', value: formValueFor(field, part, formValues) };
}

/** Form changes for "Clear": empties the AI value and what was derived from it; a value Sales typed stays. */
export function clearedFormValues(field, part, formValues) {
  const uiKey = PORTAL_TO_UI[field.portalTarget]?.[part];
  const filled = filledValues({ ...field, reviewStatus: 'draft' }, part);
  if (!uiKey || !isUnchanged(field, part, formValues)) return {};
  return Object.fromEntries(Object.keys(filled).filter((k) => formValues[k] === filled[k]).map((k) => [k, '']));
}

export { PORTAL_TO_UI };