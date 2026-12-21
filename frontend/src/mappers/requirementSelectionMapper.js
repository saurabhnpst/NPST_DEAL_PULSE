// Maps the Sales Manager's final product/module selections (from RFP requirement
// review) onto the existing lead form. The lead form keeps its own picklists, so a
// catalogue name is used only when it matches a picklist entry; anything else is
// returned as "flagged" for the Sales Manager to handle by hand. Plain JS (not TS):
// the frontend has no TypeScript compiler, and these helpers run under `node --test`.
import { PRODUCTS, PRODUCTS_2_4, MODULES, splitMulti, joinMulti } from '../data/defaults.js';

/**
 * @typedef {{ productId: string, productName: string, modules: Array<{ moduleId: string, moduleName: string }>, requirementCount: number }} FinalSelection
 * @typedef {{ name: string, reason: string }} FlaggedItem
 * @typedef {{ values: Record<string, string>, applied: string[], flagged: FlaggedItem[] }} ApplyResult
 */

const SLOTS = [
  { product: 'productTsp', module: 'module', options: PRODUCTS },
  { product: 'productTsp2', module: 'module2', options: PRODUCTS_2_4 },
  { product: 'productTsp3', module: 'module3', options: PRODUCTS_2_4 },
  { product: 'productTsp4', module: 'module4', options: PRODUCTS_2_4 },
];

/** "Super App" → "superapp"; used for case/spacing-insensitive name matching only. */
export const normalizeName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const isEmptySlot = (value) => !value || value === '—';

/**
 * Picklist entry for a catalogue name: same name ignoring case, spaces and
 * punctuation, or the picklist entry without its bracketed description
 * ("MMS (Merchant Management Suite)" matches "MMS"). Never guesses further.
 * @param {string} name
 * @param {string[]} options
 * @returns {string | null}
 */
export function matchPicklist(name, options) {
  const target = normalizeName(name);
  if (!target) return null;
  return (
    options.find((o) => normalizeName(o) === target) ||
    options.find((o) => normalizeName(o.replace(/\s*\(.*\)\s*$/, '')) === target) ||
    null
  );
}

/** Modules of one selection that exist in the lead form's module list for that product. */
function mapModules(selection, leadProduct, flagged) {
  const options = MODULES[leadProduct] || [];
  const out = [];
  for (const m of selection.modules || []) {
    const hit = matchPicklist(m.moduleName, options);
    if (hit) out.push(hit);
    else flagged.push({ name: `${selection.productName} › ${m.moduleName}`, reason: `Module is not in the lead form's ${leadProduct} module list. Pick the closest module below, or leave it; your choice stays recorded on the RFP.` });
  }
  return out;
}

/** Slot index already holding this lead product, or the first empty slot that offers it; -1 when none. */
function findSlot(values, name) {
  const existing = SLOTS.findIndex((s) => {
    const current = values[s.product];
    return !isEmptySlot(current) && normalizeName(current) === normalizeName(matchPicklist(name, s.options) || name);
  });
  if (existing >= 0) return existing;
  return SLOTS.findIndex((s) => isEmptySlot(values[s.product]) && matchPicklist(name, s.options));
}

/** Why a lead product could not be placed: slot 1 taken for a primary-only product, or every slot full. */
function slotProblem(values, name) {
  const primary = matchPicklist(name, PRODUCTS);
  if (primary && !matchPicklist(name, PRODUCTS_2_4)) {
    return `The lead form allows ${primary} only as the first Product TSP, which already holds ${values.productTsp}. Swap them below if ${primary} should be the primary product.`;
  }
  return 'No free product slot (Product TSP 1–4 are filled). Replace one below if needed.';
}

/** Shown for catalogue products the lead form does not list (e.g. TMS, ONDC). */
export const NOT_IN_LEAD_LIST =
  'Not in the lead form product list. Pick the closest lead product (or "Others") below; your catalogue choice stays recorded on the RFP.';

/**
 * Fills empty product slots (and adds modules) from the final selections, most-used
 * product first. Values the user already entered are kept; nothing is removed.
 * @param {FinalSelection[]} selections
 * @param {Record<string, string>} form current lead form values
 * @returns {ApplyResult}
 */
export function applySelectionsToLead(selections, form) {
  const values = {};
  const merged = () => ({ ...form, ...values });
  const applied = [];
  const flagged = [];
  for (const sel of selections || []) {
    if (!matchPicklist(sel.productName, PRODUCTS) && !matchPicklist(sel.productName, PRODUCTS_2_4)) {
      flagged.push({ name: sel.productName, reason: NOT_IN_LEAD_LIST });
      continue;
    }
    const idx = findSlot(merged(), sel.productName);
    if (idx < 0) {
      flagged.push({ name: sel.productName, reason: slotProblem(merged(), sel.productName) });
      continue;
    }
    const slot = SLOTS[idx];
    const leadProduct = isEmptySlot(merged()[slot.product]) ? matchPicklist(sel.productName, slot.options) : merged()[slot.product];
    values[slot.product] = leadProduct;
    const modules = mapModules(sel, leadProduct, flagged);
    if (modules.length) values[slot.module] = joinMulti([...new Set([...splitMulti(merged()[slot.module]), ...modules])]);
    applied.push(leadProduct);
  }
  return { values, applied, flagged };
}
