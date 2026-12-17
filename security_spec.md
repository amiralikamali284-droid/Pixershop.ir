# PIXERSHOP Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Product Integrity**: A product's `price`, `originalPrice`, and `stock` can only be modified by verified admins (`isAdmin()`), except during an atomic order transaction where `stock` can strictly decrease by the exact quantity recorded in the newly created `orders/{lastOrderId}` document (`stock >= 0`).
2. **Order Ownership & Immutability**: An order's `customerId` must equal `request.auth.uid` on creation, initial `status` must be `'new'`, `restocked` must be `false`, and `createdAt` must equal `request.time`. Customers cannot update or delete orders after creation; only admins can advance/change `status`. Terminal statuses (`delivered`, `canceled`) are protected against non-admin mutations.
3. **User PII Isolation**: User profiles (`/users/{userId}`) contain PII (`phone`, `email`, `addr`) and can only be read or modified by the owning user (`request.auth.uid == userId`) or an admin (`isAdmin()`). No credentials or passwords are stored in Firestore.
4. **Role & Privilege Protection**: Users cannot grant themselves admin roles (`admins` collection is admin-only; `users` schema rejects any `role` or `isAdmin` ghost fields).
5. **Coupon Enumeration Prevention**: Customers can look up a specific coupon by exact document ID (`/coupons/{codeId}`), while `list` and writes on `/coupons` are strictly restricted to admins.
6. **Media Storage Safety**: Product images (`<= 5 MB`) and videos (`<= 25 MB`) are stored in Firebase Storage, never as Base64 strings in Firestore.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Assigned Admin on User Profile**: `setDoc(doc(db, 'users', uid), { uid, isAdmin: true, role: 'admin', createdAt: serverTimestamp(), updatedAt: serverTimestamp() })` -> Rejected (`hasOnly` rejects `isAdmin`/`role`).
2. **Admin Registry Injection**: `setDoc(doc(db, 'admins', uid), { uid, name: 'Hacker', role: 'admin', createdAt: serverTimestamp() })` as non-admin -> Rejected.
3. **Client Price Tampering**: `updateDoc(doc(db, 'products', pid), { price: 1 })` as customer -> Rejected.
4. **Arbitrary Stock Tampering Without Order**: `updateDoc(doc(db, 'products', pid), { stock: 0, updatedAt: serverTimestamp() })` as customer -> Rejected (no `lastOrderId` / `getAfter` atomic order).
5. **Negative Stock Attack**: `updateDoc(doc(db, 'products', pid), { stock: -5, lastOrderId: oid, updatedAt: serverTimestamp() })` -> Rejected (`stock >= 0`).
6. **Order Identity Spoofing**: `setDoc(doc(db, 'orders', oid), { customerId: 'victim_uid', status: 'new', ... })` -> Rejected (`customerId == request.auth.uid`).
7. **Order Status Bypass on Create**: `setDoc(doc(db, 'orders', oid), { customerId: uid, status: 'delivered', ... })` -> Rejected (`status == 'new'`).
8. **Customer Modifying Order Status**: `updateDoc(doc(db, 'orders', oid), { status: 'confirmed' })` as customer -> Rejected.
9. **Blanket Order List Scraping**: `getDocs(collection(db, 'orders'))` without `where('customerId', '==', uid)` as customer -> Rejected (`resource.data.customerId == request.auth.uid`).
10. **PII Read by Another User**: `getDoc(doc(db, 'users', 'other_uid'))` as non-admin -> Rejected.
11. **Timestamp Forgery**: `setDoc(doc(db, 'orders', oid), { ..., createdAt: new Date(0) })` -> Rejected (`createdAt == request.time`).
12. **Document ID Poisoning / Oversized Payload**: `setDoc(doc(db, 'products', 'x'.repeat(200)), ...)` or `name: 'a'.repeat(500)` -> Rejected (`isValidId` and string `.size()` limits).
