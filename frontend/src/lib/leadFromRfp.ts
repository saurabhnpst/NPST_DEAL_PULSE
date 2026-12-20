import { SALUTATIONS, STATES } from '../data/defaults.js';

export type FormValues = Record<string, unknown>;

/** "Ms. Asha Verma, Manager" → salutation, first, middle and last name; what follows a comma is not the name. */
export function splitName(value: string): Record<string, string> {
  const words = value.split(',')[0].split(/\s+/).filter(Boolean);
  const title = (SALUTATIONS as string[]).find((s) => s.replace('.', '').toLowerCase() === words[0]?.replace('.', '').toLowerCase());
  if (title) words.shift();
  if (words.length === 0) return {};
  const [firstName, ...rest] = words;
  const lastName = rest.pop();
  return {
    ...(title ? { salutation: title } : {}),
    firstName,
    ...(rest.length ? { middleName: rest.join(' ') } : {}),
    ...(lastName ? { lastName } : {}),
  };
}

/** SPOC 2 has only a first and a last name on the form. */
function spocName(value: string): Record<string, string> {
  const { firstName, middleName, lastName } = splitName(value);
  const last = [middleName, lastName].filter(Boolean).join(' ');
  return { ...(firstName ? { spocFirstName: firstName } : {}), ...(last ? { spocLastName: last } : {}) };
}

/** State and PIN code have their own fields: "14 Example Road, Sangli, Maharashtra 416416" → "14 Example Road, Sangli". */
const STATE_AND_PIN = new RegExp(`[\\s,.-]*(?:${(STATES as string[]).join('|')})?[\\s,.-]*(?:\\d{3}\\s?\\d{3})?[\\s,.]*$`, 'i');

const withoutEndDot = (value: string) => value.replace(/[.,;]+$/, '');

/**
 * Lead-form values for one extracted value. Picklists only take their own entries;
 * a value that does not fit is left out, so Sales fills it by hand.
 */
export function leadValues(uiKey: string, value: string): Record<string, string> {
  switch (uiKey) {
    case 'firstName': return splitName(value);
    case 'spocFirstName': return spocName(value);
    case 'state': {
      const state = (STATES as string[]).find((s) => s.toLowerCase() === value.toLowerCase());
      return state ? { state } : {};
    }
    case 'street': return { street: value.replace(STATE_AND_PIN, '') };
    case 'leadSource': return { leadSource: 'Tender Portal' }; // the RFP names a procurement portal
    case 'timeline': return { timelineKnown: 'Yes', timeline: value };
    case 'email':
    case 'spocEmail':
    case 'website': return { [uiKey]: withoutEndDot(value) };
    default: return { [uiKey]: value };
  }
}

/** Form fields that together hold one extracted value. */
const PARTS: Record<string, string[]> = {
  firstName: ['salutation', 'firstName', 'middleName', 'lastName'],
  spocFirstName: ['spocFirstName', 'spocLastName'],
};

export const leadParts = (uiKey: string): string[] => PARTS[uiKey] ?? [uiKey];

const text = (value: unknown) => (value == null || value === '—' ? '' : String(value).trim());

/** The extracted value as it now stands on the lead form. */
export function leadFormText(uiKey: string, form: FormValues): string {
  return leadParts(uiKey).map((key) => text(form[key])).filter(Boolean).join(' ');
}

/** Fields a new lead needs; only these are marked when the RFP does not state them. */
export const NEEDED_FOR_LEAD = ['company', 'leadSource', 'firstName', 'email', 'phone', 'website', 'productTsp'];

/**
 * Keeps what Sales typed: an RFP value only goes into a field that is empty, still has
 * its default, or was filled by an earlier extraction.
 */
export function keepTyped<T>(filled: Record<string, T>, form: FormValues, defaults: FormValues, earlierTags: Record<string, unknown> | null): Record<string, T> {
  const typed = (key: string) =>
    text(form[key]) !== '' && text(form[key]) !== text(defaults[key]) && (!earlierTags?.[key] || earlierTags[key] === 'missing');
  return Object.fromEntries(Object.entries(filled).filter(([key]) => !typed(key)));
}
