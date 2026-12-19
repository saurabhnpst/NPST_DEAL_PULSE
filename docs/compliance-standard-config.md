# Compliance standard — where to change it

When Pre-Sales clicks **Start with standard lines** on a deal, the matrix is created from one active
compliance-service configuration. Which one is decided by a small config file you can edit.

> The five standard lines are a **starter template, not approved regulatory content**. The approved NPCI/RBI requirements
> still have to come from Compliance and the SMEs (TBD-23).

## The file

`frontend/src/config/complianceConfig.js`

| Setting | What it does | Today |
|---|---|---|
| `COMPLIANCE_DOMAINS` | domains that have a standard configuration | `UPI`, `BBPS`, `IMPS` |
| `PRODUCT_COMPLIANCE_DOMAIN` | opportunity product → domain | `UPI → UPI`, `BBPS → BBPS`, `IMPS → IMPS` |
| `DEFAULT_COMPLIANCE_DOMAIN` | domain for every product not in the map | `UPI` ("use the standard for now") |
| `STANDARD_CONFIG_PREFIX` | name of the seeded configuration | `DealPulse standard — ` + domain |

The page tells the user which standard was used, and says so when the default was applied
(e.g. "Matrix started from the UPI standard (default — CBDC has no own standard)").
If the configuration for the chosen domain is missing, starting the matrix fails with a clear message —
it never silently picks another configuration.

## Common changes

**Send another product to a domain** — add a line to `PRODUCT_COMPLIANCE_DOMAIN`:

```js
export const PRODUCT_COMPLIANCE_DOMAIN = {
  UPI: 'UPI',
  BBPS: 'BBPS',
  IMPS: 'IMPS',
  'UPI 123': 'UPI',          // example
  'BBPS Retail': 'BBPS',     // example
};
```

**Change the default without editing code** — in `frontend/.env`:

```env
VITE_COMPLIANCE_DEFAULT_DOMAIN=BBPS     # UPI, BBPS or IMPS; anything else falls back to UPI
```

Restart `npm run start:frontend` (or rebuild) after changing `.env`.

**Add a new domain (e.g. CBDC)**

1. Add `'CBDC'` to `DOMAINS` in `backend/scripts/seed-compliance-standard.mjs` and run
   `npm --prefix backend run seed:compliance` — this creates the configuration "DealPulse standard — CBDC".
2. Add `'CBDC'` to `COMPLIANCE_DOMAINS` and `CBDC: 'CBDC'` to `PRODUCT_COMPLIANCE_DOMAIN`.

**Change the standard requirement lines** — edit `REQUIREMENTS` in `backend/scripts/seed-compliance-standard.mjs`
(new codes are added; existing ones are never overwritten) and keep `frontend/src/data/complianceTemplates.js` in step.

## Sign-off rule (for reference)

A matrix can be signed off when every row is **approved** and **answered**. Partial and Non-compliant answers are
allowed (they are declared positions, not open work); only rows still "Awaiting response" block sign-off.
Rule location: `backend/apps/compliance-service/src/matrices/matrices.service.ts` → `countIncompleteForAssessment`.
