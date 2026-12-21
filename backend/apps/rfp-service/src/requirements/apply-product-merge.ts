/** Aligns with frontend/src/mappers/requirementSelectionMapper.js and defaults.js picklists. */

export interface SelectionInput {
  productName: string;
  modules: Array<{ moduleName: string }>;
}

export interface ApplyProductMergeResult {
  productTsp?: string;
  productTsp2?: string;
  productTsp3?: string;
  productTsp4?: string;
  moduleUpi?: string[];
  moduleBbps?: string[];
  moduleImps?: string[];
  applied: string[];
  flagged: Array<{ name: string; reason: string }>;
}

const PRODUCTS_PRIMARY = [
  'UPI', 'BBPS', 'CBDC', 'Customization', 'EFRM', 'ERP', 'HSM', 'IMPS', 'MBPS', 'ODR', 'QYNX', 'RedHat', 'Super App', 'AML', 'CHS',
  'Embedded Payments', 'RIDP', 'EWS', 'UPI 123', 'F5', 'IBMB', 'Interoperable IBMB', 'Banking Connect (IBMB)', 'Evok',
  'Banking SuperApp + Omnichannel', 'BBPS Corporate (B2B)', 'BBPS Retail', 'CashPoint', 'DPDP', 'ERP - Infinity', 'KMS', 'LPaaS',
  'MMS (Merchant Management Suite)', 'OBS', 'QYNX/Soundbox', 'Run Time Application', 'Wallet Payment', 'NA', 'Others',
] as const;

const PRODUCTS_2_4 = [
  'BBPS', 'CBDC', 'Customization', 'EFRM', 'ERP', 'HSM', 'IMPS', 'MBPS', 'ODR', 'QYNX', 'RedHat', 'Super App', 'UPI', 'UPI 123',
  'F5', 'IBMB', 'Interoperable IBMB', 'Others',
] as const;

const SLOTS = [
  { key: 'productTsp' as const, options: PRODUCTS_PRIMARY },
  { key: 'productTsp2' as const, options: PRODUCTS_2_4 },
  { key: 'productTsp3' as const, options: PRODUCTS_2_4 },
  { key: 'productTsp4' as const, options: PRODUCTS_2_4 },
];

export const normalizeName = (s: string): string => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function matchPicklist(name: string, options: readonly string[]): string | null {
  const target = normalizeName(name);
  if (!target) return null;
  return (
    options.find((o) => normalizeName(o) === target) ||
    options.find((o) => normalizeName(o.replace(/\s*\(.*\)\s*$/, '')) === target) ||
    null
  );
}

const isEmpty = (v?: string | null): boolean => !v || v === '—';

type SlotForm = Partial<Record<'productTsp' | 'productTsp2' | 'productTsp3' | 'productTsp4', string | undefined>>;

function findSlot(values: SlotForm, name: string): number {
  const existing = SLOTS.findIndex((s) => {
    const current = values[s.key];
    return !isEmpty(current) && normalizeName(current || '') === normalizeName(matchPicklist(name, s.options) || name);
  });
  if (existing >= 0) return existing;
  return SLOTS.findIndex((s) => isEmpty(values[s.key]) && matchPicklist(name, s.options));
}

/** Fills empty lead product slots only; same product is not placed twice. */
export function mergeSelectionsIntoLeadForm(
  selections: SelectionInput[],
  current: SlotForm,
): ApplyProductMergeResult {
  const values: SlotForm = { ...current };
  const applied: string[] = [];
  const flagged: ApplyProductMergeResult['flagged'] = [];

  for (const sel of selections || []) {
    if (!matchPicklist(sel.productName, PRODUCTS_PRIMARY) && !matchPicklist(sel.productName, PRODUCTS_2_4)) {
      flagged.push({
        name: sel.productName,
        reason: 'Not in the lead form product list; catalogue choice remains on the RFP.',
      });
      continue;
    }
    const idx = findSlot(values, sel.productName);
    if (idx < 0) {
      flagged.push({ name: sel.productName, reason: 'No free product slot on the lead (slots 1–4 are full).' });
      continue;
    }
    const slot = SLOTS[idx];
    const leadProduct =
      isEmpty(values[slot.key]) ? matchPicklist(sel.productName, slot.options) : values[slot.key];
    if (!leadProduct) continue;
    values[slot.key] = leadProduct;
    if (!applied.some((a) => normalizeName(a) === normalizeName(leadProduct))) {
      applied.push(leadProduct);
    }
  }

  const patch: ApplyProductMergeResult = { applied, flagged };
  if (values.productTsp && values.productTsp !== current.productTsp) patch.productTsp = values.productTsp;
  if (values.productTsp2 && values.productTsp2 !== current.productTsp2) patch.productTsp2 = values.productTsp2;
  if (values.productTsp3 && values.productTsp3 !== current.productTsp3) patch.productTsp3 = values.productTsp3;
  if (values.productTsp4 && values.productTsp4 !== current.productTsp4) patch.productTsp4 = values.productTsp4;
  return patch;
}

export function catalogueProductsString(selections: SelectionInput[]): string {
  const names = [...new Set(selections.map((s) => s.productName.trim()).filter(Boolean))];
  return names.join('; ');
}

export interface OppProductSlot {
  productSlot: number;
  productTsp: string;
  modules: string[];
}

/** Merge RFP selections into opportunity product slots without duplicating productTsp. */
export function mergeSelectionsIntoOpportunityProducts(
  existing: OppProductSlot[],
  selections: SelectionInput[],
): OppProductSlot[] {
  const sorted = [...(existing || [])].sort((a, b) => a.productSlot - b.productSlot);
  const byName = new Set(sorted.map((p) => normalizeName(p.productTsp)));
  const out = [...sorted];
  let nextSlot = out.length ? Math.max(...out.map((p) => p.productSlot)) + 1 : 1;
  for (const sel of selections) {
    const tsp = sel.productName.trim().slice(0, 64);
    if (!tsp || byName.has(normalizeName(tsp))) continue;
    const modules = [...new Set((sel.modules || []).map((m) => m.moduleName.trim()).filter(Boolean))];
    if (nextSlot > 4) break;
    out.push({ productSlot: nextSlot, productTsp: tsp, modules });
    byName.add(normalizeName(tsp));
    nextSlot += 1;
  }
  return out.sort((a, b) => a.productSlot - b.productSlot);
}