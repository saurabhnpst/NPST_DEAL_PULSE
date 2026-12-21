import { applySelectionsToLead, matchPicklist } from '../mappers/requirementSelectionMapper.js';
import { PRODUCTS } from '../data/defaults.js';

interface Choice { productId?: string | null; productName?: string | null }
export interface ReviewItem {
  requirement: { id: string };
  suggestion?: (Choice & { status?: string; confidence?: number | string | null; ambiguous?: boolean }) | null;
  decision?: (Choice & { action?: string }) | null;
}

export interface MappedProduct {
  productId: string;
  productName: string;
  state: 'waiting' | 'accepted' | 'rejected';
  /** Requirements that point to this product. */
  count: number;
  /** Suggestions for this product Sales has not decided yet. */
  openIds: string[];
}

/** Product slots on the lead form that were filled from the mapping, and the products already placed once. */
export interface MappedSlots { slots: Record<string, string>; placed: string[] }
export const NO_SLOTS: MappedSlots = { slots: {}, placed: [] };

const MIN_CONFIDENCE = 0.5;
const CHOSEN = new Set(['ACCEPTED', 'CHANGED', 'MANUAL']);

/** A suggestion clear enough to show as a product of the deal; unsure ones stay in the list only. */
const isClear = (s: ReviewItem['suggestion']) =>
  s?.status === 'SUGGESTED' && Boolean(s.productId) && !s.ambiguous && (s.confidence == null || Number(s.confidence) >= MIN_CONFIDENCE);

/** The products the requirements point to, most requirements first. Sales decisions count before suggestions. */
export function mappedProducts(items: ReviewItem[]): MappedProduct[] {
  const byId = new Map<string, MappedProduct & { accepted: boolean }>();
  const entry = (choice: Choice) => {
    const productId = String(choice.productId);
    const known = byId.get(productId) ?? { productId, productName: choice.productName ?? '', state: 'rejected' as const, count: 0, openIds: [], accepted: false };
    byId.set(productId, known);
    return known;
  };
  for (const { requirement, suggestion, decision } of items) {
    const decided = decision && decision.action !== 'CLEARED';
    if (suggestion && isClear(suggestion)) {
      const product = entry(suggestion);
      if (!decided) product.openIds.push(requirement.id);
      if (!decided) product.count++;
    }
    if (decided && CHOSEN.has(decision.action ?? '') && decision.productId) {
      const product = entry(decision);
      product.accepted = true;
      product.count++;
    }
  }
  return [...byId.values()]
    .map(({ accepted, ...p }): MappedProduct => ({ ...p, state: accepted ? 'accepted' : p.openIds.length ? 'waiting' : 'rejected' }))
    .sort((a, b) => b.count - a.count);
}

const leadName = (product: MappedProduct): string => matchPicklist(product.productName, PRODUCTS) ?? product.productName;

/** Puts each mapped product once into an empty product slot, and empties the slot again when Sales rejects it. */
export function fillMappedProducts(
  form: Record<string, string>, mapped: MappedSlots, products: MappedProduct[],
): { form: Record<string, string>; mapped: MappedSlots } {
  const next = { ...form };
  const slots = { ...mapped.slots };
  const rejected = new Set(products.filter((p) => p.state === 'rejected').map(leadName));
  for (const [slot, name] of Object.entries(slots)) {
    if (!rejected.has(name)) continue;
    if (next[slot] === name) next[slot] = slot === 'productTsp' ? '' : '—';
    delete slots[slot];
  }
  const fresh = products.filter((p) => p.state !== 'rejected' && !mapped.placed.includes(p.productId));
  for (const product of fresh) {
    const selection = { productId: product.productId, productName: product.productName, modules: [], requirementCount: product.count };
    const { values } = applySelectionsToLead([selection], next) as { values: Record<string, string> };
    for (const [slot, name] of Object.entries(values)) {
      if (next[slot] === name) continue;
      next[slot] = name;
      slots[slot] = name;
    }
  }
  return { form: next, mapped: { slots, placed: [...mapped.placed, ...fresh.map((p) => p.productId)] } };
}

/** Products on the form that came from the mapping and still need a decision by Sales. */
export function waitingProducts(form: Record<string, string>, mapped: MappedSlots, products: MappedProduct[]): string[] {
  const waiting = new Set(products.filter((p) => p.state === 'waiting').map(leadName));
  return Object.entries(mapped.slots).filter(([slot, name]) => form[slot] === name && waiting.has(name)).map(([, name]) => name);
}
