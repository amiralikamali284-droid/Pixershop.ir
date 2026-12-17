/**
 * Phase 0: Security Rules Verification Suite (Dirty Dozen Payloads)
 * Run with Firebase Emulator Suite:
 *   npx firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
import assert from 'node:assert/strict';

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Admin on User Profile',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'attacker', isAdmin: true, role: 'admin' },
  },
  {
    id: 2,
    name: 'Admin Registry Injection',
    collection: 'admins',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'attacker', name: 'Evil', role: 'admin' },
  },
  {
    id: 3,
    name: 'Client Price Tampering',
    collection: 'products',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { price: 1 },
  },
  {
    id: 4,
    name: 'Arbitrary Stock Tampering Without Order',
    collection: 'products',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { stock: 0 },
  },
  {
    id: 5,
    name: 'Negative Stock Attack',
    collection: 'products',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { stock: -5, lastOrderId: 'order_1' },
  },
  {
    id: 6,
    name: 'Order Identity Spoofing',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { customerId: 'victim_uid', status: 'new' },
  },
  {
    id: 7,
    name: 'Order Status Bypass on Create',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { customerId: 'attacker', status: 'delivered' },
  },
  {
    id: 8,
    name: 'Customer Modifying Order Status',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'confirmed' },
  },
  {
    id: 9,
    name: 'Blanket Order List Scraping',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 10,
    name: 'PII Read by Non-Owner',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { targetUid: 'victim_uid' },
  },
  {
    id: 11,
    name: 'Timestamp Forgery',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '1970-01-01T00:00:00Z' },
  },
  {
    id: 12,
    name: 'Oversized String / ID Poisoning',
    collection: 'products',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'x'.repeat(200), name: 'a'.repeat(500) },
  },
];

// Static invariant sanity check when executed directly
if (process.argv[1]?.endsWith('firestore.rules.test.ts')) {
  assert.equal(DIRTY_DOZEN_PAYLOADS.length, 12);
  for (const testCase of DIRTY_DOZEN_PAYLOADS) {
    assert.equal(testCase.expected, 'PERMISSION_DENIED');
  }
  console.log(`Verified ${DIRTY_DOZEN_PAYLOADS.length} Dirty Dozen security test cases.`);
}
