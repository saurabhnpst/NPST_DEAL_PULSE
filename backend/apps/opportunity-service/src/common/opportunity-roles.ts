/**
 * Who may change an opportunity (decided by the business on 2026-12-18):
 * - RFP deal: Pre-Sales from Qualification through Proposal (including the move into Negotiation);
 *   from Negotiation on, Sales.
 * - Non-RFP deal: Sales at every stage.
 * - Hold, close (Won / Lost / No Bid), PO receipt and creating a deal: Sales.
 * - Fallback plan and reopen: the P&L Head; reopening needs the owning Sales user's request first (2026-12-19).
 * - The Pre-Sales person on an RFP deal: chosen and changed by Sales at every stage (2026-12-19).
 * - Pre-PO evaluations, create and edit: Pre-Sales (decided 2026-12-19).
 * Calls from other DealPulse services are not limited here; they check their own callers.
 */
export type OpportunityAction = 'create' | 'edit' | 'hold' | 'po' | 'reopen' | 'fallback' | 'evaluate' | 'request-reevaluation' | 'tag-presales';

export const PRESALES_STAGES = ['Qualification', 'Needs Analysis', 'Impact Analysis', 'Proposal'] as const;

export interface DealForRoles {
  stage: string;
  presalesUserId: string | null;
  presalesName?: string | null;
  tender: string | null;
}

/** Same test as the portal: a deal with a Pre-Sales owner or a tender type other than "Non RFP". */
export function isRfpDeal(deal: DealForRoles): boolean {
  return !!deal.presalesUserId || (deal.tender || 'Non RFP') !== 'Non RFP';
}

/** Auth Service roles allowed to do `action`; `deal` is needed for `edit`. */
export function rolesFor(action: OpportunityAction, deal?: DealForRoles): string[] {
  switch (action) {
    case 'reopen':
    case 'fallback':
      return ['pl_head'];
    case 'evaluate':
      return ['presales'];
    case 'edit':
      return deal && isRfpDeal(deal) && (PRESALES_STAGES as readonly string[]).includes(deal.stage) ? ['presales'] : ['sales'];
    default:
      return ['sales'];
  }
}

const LABEL: Record<string, string> = { sales: 'Sales', presales: 'Pre-Sales', pl_head: 'the P&L Head' };

export function refusalMessage(action: OpportunityAction, allowed: string[], deal?: DealForRoles): string {
  const who = allowed.map((r) => LABEL[r] ?? r).join(' or ');
  if (action !== 'edit' || !deal) return `Only ${who} can do this`;
  const kind = isRfpDeal(deal) ? 'an RFP deal' : 'a non-RFP deal';
  return `Only ${who} can change ${kind} at ${deal.stage}`;
}
