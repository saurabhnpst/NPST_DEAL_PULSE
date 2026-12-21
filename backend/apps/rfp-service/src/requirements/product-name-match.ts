import { SUGGESTION_STATUS } from '../common/constants/rfp-requirement.constants';
import { CatalogueProduct } from '../clients/catalogue.client';
import { emptySuggestion, SuggestionDraft } from './llm-product-suggester.service';

/** "Superapp" also matches "Super App" and "super-app", but never part of a longer word. */
function namePattern(name: string): RegExp {
  const letters = [...name.replace(/[^\p{L}\p{N}]/gu, '')].join('[\\s-]?');
  return new RegExp(`(?<![\\p{L}\\p{N}])${letters}(?![\\p{L}\\p{N}])`, 'iu');
}

/**
 * Suggestion for a requirement that names a catalogue product, used when AI gave none.
 * Only the name counts, nothing is inferred; Sales still decides. Null when no product is named.
 */
export function suggestByName(requirementText: string, catalogue: CatalogueProduct[]): SuggestionDraft | null {
  const named = catalogue
    .filter((product) => /[\p{L}\p{N}]{2}/u.test(product.name))
    .map((product) => ({ product, hit: namePattern(product.name).exec(requirementText) }))
    .filter((match) => match.hit !== null)
    .sort((a, b) => (a.hit?.index ?? 0) - (b.hit?.index ?? 0));
  const first = named[0];
  if (!first) return null;
  return {
    ...emptySuggestion(SUGGESTION_STATUS.SUGGESTED, null, `The requirement names ${named.map((n) => n.product.name).join(' and ')}. Matched by name, not by AI.`),
    productId: first.product.id,
    productName: first.product.name,
    evidence: first.hit?.[0] ?? null,
    ambiguous: named.length > 1,
  };
}
