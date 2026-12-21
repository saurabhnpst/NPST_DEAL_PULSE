import test from 'node:test';
import assert from 'node:assert/strict';
import { fillMappedProducts, mappedProducts, NO_SLOTS, waitingProducts } from './mappedProducts.ts';

const suggest = (id, productId, productName, extra = {}) => ({ requirement: { id }, suggestion: { status: 'SUGGESTED', productId, productName, confidence: null, ambiguous: false, ...extra }, decision: null });
const decided = (item, action, product = {}) => ({ ...item, decision: { action, ...product } });
const UPI = { productId: '3', productName: 'UPI' };
const EMPTY = { productTsp: '', productTsp2: '—', productTsp3: '—', productTsp4: '—' };
const ITEMS = [suggest('r1', '6', 'BBPS'), suggest('r2', '3', 'UPI'), suggest('r3', '3', 'UPI'), suggest('r4', '5', 'Superapp', { confidence: 0.3 }), suggest('r5', '4', 'IMPS', { ambiguous: true }), { requirement: { id: 'r6' } }];
const short = (items) => mappedProducts(items).map((p) => [p.productName, p.state, p.count]);

test('products are listed by how many requirements point to them; unsure suggestions are left out', () => {
  assert.deepEqual(short(ITEMS), [['UPI', 'waiting', 2], ['BBPS', 'waiting', 1]]);
  assert.deepEqual(mappedProducts(ITEMS)[0].openIds, ['r2', 'r3']);
  assert.deepEqual(mappedProducts([]), []);
});

test('a Sales decision decides the state of a product', () => {
  const [bbps, upi1, upi2] = ITEMS;
  assert.deepEqual(short([bbps, decided(upi1, 'ACCEPTED', UPI), decided(upi2, 'REJECTED')]), [['BBPS', 'waiting', 1], ['UPI', 'accepted', 1]]);
  assert.deepEqual(short([decided(bbps, 'CHANGED', UPI)]), [['UPI', 'accepted', 1], ['BBPS', 'rejected', 0]]);
  assert.deepEqual(short([decided(bbps, 'CLEARED')]), [['BBPS', 'waiting', 1]]);
});

test('mapped products fill empty product fields and wait for Sales', () => {
  const products = mappedProducts(ITEMS);
  const { form, mapped } = fillMappedProducts(EMPTY, NO_SLOTS, products);
  assert.deepEqual(form, { ...EMPTY, productTsp: 'UPI', productTsp2: 'BBPS' });
  assert.deepEqual(waitingProducts(form, mapped, products), ['UPI', 'BBPS']);
  assert.deepEqual(waitingProducts({ ...form, productTsp: 'ERP' }, mapped, products), ['BBPS']);
});

test('a product Sales already chose is kept and needs no second review', () => {
  const products = mappedProducts(ITEMS);
  const { form, mapped } = fillMappedProducts({ ...EMPTY, productTsp: 'UPI' }, NO_SLOTS, products);
  assert.equal(form.productTsp2, 'BBPS');
  assert.deepEqual(waitingProducts(form, mapped, products), ['BBPS']);
});

test('rejecting empties the field, and a product is never filled in twice', () => {
  const first = fillMappedProducts(EMPTY, NO_SLOTS, mappedProducts(ITEMS));
  const [bbps, upi1, upi2] = ITEMS;
  const after = mappedProducts([decided(bbps, 'REJECTED'), decided(upi1, 'ACCEPTED', UPI), decided(upi2, 'ACCEPTED', UPI)]);
  const second = fillMappedProducts(first.form, first.mapped, after);
  assert.deepEqual(second.form, { ...EMPTY, productTsp: 'UPI' });
  assert.deepEqual(waitingProducts(second.form, second.mapped, after), []);
  const emptied = fillMappedProducts({ ...second.form, productTsp: '' }, second.mapped, after);
  assert.equal(emptied.form.productTsp, '');
});

test('a catalogue product the lead form does not list is not forced in', () => {
  const products = mappedProducts([suggest('r1', '10', 'ONDC'), suggest('r2', '5', 'Superapp')]);
  assert.deepEqual(fillMappedProducts(EMPTY, NO_SLOTS, products).form, { ...EMPTY, productTsp: 'Super App' });
});
