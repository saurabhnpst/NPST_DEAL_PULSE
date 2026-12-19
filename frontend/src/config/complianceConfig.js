/**
 * Compliance standard used when Pre-Sales clicks "Start with standard lines" on a deal.
 * How to change it: docs/compliance-standard-config.md
 *
 * A matrix starts from the active compliance-service configuration named
 *   `${STANDARD_CONFIG_PREFIX}${domain}`   e.g. "DealPulse standard — UPI"
 * (created by `npm --prefix backend run seed:compliance`).
 */

/** Name prefix of the seeded standard configurations (see backend/scripts/seed-compliance-standard.mjs). */
export const STANDARD_CONFIG_PREFIX = 'DealPulse standard — ';

/** Compliance domains that have a standard configuration today (PRD: UPI, IMPS, BBPS). */
export const COMPLIANCE_DOMAINS = ['UPI', 'BBPS', 'IMPS'];

/**
 * Opportunity product (productTsp) → compliance domain.
 * Only exact domain products are mapped. Add a line here to send another product to a domain,
 * e.g. 'UPI 123': 'UPI' — that is a business decision, so nothing beyond the exact names is mapped yet.
 */
export const PRODUCT_COMPLIANCE_DOMAIN = {
  UPI: 'UPI',
  BBPS: 'BBPS',
  IMPS: 'IMPS',
};

/**
 * Domain used for every product not listed above. "Use the standard for now":
 * UPI unless overridden with VITE_COMPLIANCE_DEFAULT_DOMAIN in frontend/.env (UPI, BBPS or IMPS).
 */
const envDefault = String(import.meta.env?.VITE_COMPLIANCE_DEFAULT_DOMAIN || '').trim().toUpperCase();
export const DEFAULT_COMPLIANCE_DOMAIN = COMPLIANCE_DOMAINS.includes(envDefault) ? envDefault : 'UPI';

/** Domain for an opportunity, and whether it came from the default (product not mapped). */
export function complianceDomainFor(productTsp) {
  const mapped = PRODUCT_COMPLIANCE_DOMAIN[String(productTsp || '').trim()];
  return mapped ? { domain: mapped, usedDefault: false } : { domain: DEFAULT_COMPLIANCE_DOMAIN, usedDefault: true };
}
