import { productsForCxoRole } from '../config/mock/cxoProductMapping.js';

export function assignedProductNames(role) {
  return productsForCxoRole(role);
}

export function recordTouchesProduct(record, productName) {
  const products = record.products || record.product || [];
  const list = Array.isArray(products) ? products : [products];
  return list.includes(productName);
}

export function filterByAssignedProducts(role, records) {
  const assigned = new Set(assignedProductNames(role));
  if (!assigned.size) return [];
  return records.filter((r) => {
    const products = r.products || (r.product ? [r.product] : []);
    return products.some((p) => assigned.has(p));
  });
}

export function canAccessOpportunity(role, opportunity) {
  if (!opportunity) return false;
  return filterByAssignedProducts(role, [opportunity]).length > 0;
}

export function canAccessProductName(role, productName) {
  return assignedProductNames(role).includes(productName);
}