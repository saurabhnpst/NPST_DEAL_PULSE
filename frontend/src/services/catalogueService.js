import { apiFetch } from '../api/apiClient.js';
import { endpoints } from '../api/endpoints.js';
import { unwrapApiBody } from '../api/unwrap.js';

async function call(path, init) {
  return unwrapApiBody(await apiFetch(path, init));
}

const asList = (body) => (Array.isArray(body) ? body : []);
const json = (method, payload) => ({ method, body: JSON.stringify(payload) });

/** Configurable product catalogue (Assignment Service). Changes are admin-only on the server. */
export const catalogueService = {
  /** @param {{ q?: string, status?: 'active'|'inactive'|'all' }} query */
  list: async ({ q = '', status = 'all' } = {}) => {
    const params = new URLSearchParams({ status });
    if (q.trim()) params.set('q', q.trim());
    return asList(await call(`${endpoints.catalogue}?${params}`));
  },
  createProduct: (payload) => call(endpoints.catalogueProducts, json('POST', payload)),
  updateProduct: (id, payload) => call(endpoints.catalogueProduct(id), json('PATCH', payload)),
  history: async (id) => asList(await call(endpoints.catalogueProductHistory(id))),
  createModule: (productId, payload) => call(endpoints.catalogueModules(productId), json('POST', payload)),
  updateModule: (productId, moduleId, payload) => call(endpoints.catalogueModule(productId, moduleId), json('PATCH', payload)),
};
