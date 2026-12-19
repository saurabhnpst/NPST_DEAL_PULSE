#!/usr/bin/env node
/**
 * Sets the default Tech Lead of each product from apps/assignment-service/config/tech-leads.json.
 * Fills products without one and replaces placeholders; a real person already set is never overwritten.
 * Safe to run again. Needs the backend running:  npm run seed:tech-leads   (from backend/)
 */
import { readFileSync } from 'fs';
import { adminApi } from './lib/admin-session.mjs';

const file = process.env.TECH_LEADS_FILE || 'apps/assignment-service/config/tech-leads.json';
const { productTechLeads, placeholders } = JSON.parse(readFileSync(file, 'utf8'));
const placeholderIds = new Set(placeholders.map((p) => String(p.id)));
const api = await adminApi();
const products = await api('GET', '/product-verticals');

for (const [name, wanted] of Object.entries(productTechLeads)) {
  const product = products.find((p) => p.productTsp === name);
  const current = product?.techLeadUserId ? String(product.techLeadUserId) : null;
  if (!product) console.log(`skipped ${name}: not in the product catalogue`);
  else if (current === String(wanted)) console.log(`unchanged ${name}: ${product.techLeadName}`);
  else if (current && !placeholderIds.has(current)) console.log(`kept ${name}: ${product.techLeadName} is already set`);
  else {
    const saved = await api('PATCH', `/product-verticals/${product.id}`, { techLeadUserId: wanted });
    console.log(`set ${name}: ${saved.techLeadName}`);
  }
}
