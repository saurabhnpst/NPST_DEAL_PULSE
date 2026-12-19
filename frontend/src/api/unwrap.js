/** Normalize gateway / service JSON envelopes to the payload value. */
export function unwrapApiBody(body) {
  if (body != null && typeof body === 'object' && 'success' in body && 'data' in body) {
    return body.data;
  }
  return body;
}

/** List endpoints may return `{ success, data, meta }` or `{ data, meta }` or a bare array. */
export function unwrapPaginated(body) {
  if (body != null && typeof body === 'object' && !Array.isArray(body)) {
    if ('success' in body && 'data' in body) {
      return { items: body.data, meta: body.meta };
    }
    if ('data' in body && Array.isArray(body.data)) {
      return { items: body.data, meta: body.meta };
    }
  }
  const items = Array.isArray(body) ? body : [];
  return { items, meta: undefined };
}