# Security Specification — [OSG] Old School Games (Payload-First TDD)

## 1. Data Invariants
1. **Admin-Only Catalog & Order Management**: Only authenticated, email-verified administrators (`kakashigabriel2013@gmail.com` or UID present in `/admins/{uid}`) may mutate `/games/{gameId}` and `/store_settings/{settingId}`, or read/update/delete `/orders/{orderId}`.
2. **Public Storefront Read**: Visitors may read (`get`, `list`) `/games/{gameId}` and `/store_settings/{settingId}` without signing in.
3. **Create-Only Public Orders**: Shoppers clicking WhatsApp order buttons may create `/orders/{orderId}` strictly with `status == 'novo'`, validated schema, bounded item arrays (1..50), server timestamps (`request.time`), and `finalTotal <= regularSubtotal`. Visitors can NEVER read, list, update, or delete orders.
4. **Product Code Integrity**: Optional `code` on `/games/{gameId}` matches `^[A-Z0-9\-]+$` with length `2..24`.
5. **PII Isolation**: `/admins/{adminUid}` and `/orders/{orderId}` are strictly inaccessible to non-admin users.
6. **Immutable Ownership & Timestamps**: `createdBy`, `createdAt`, and order snapshots (`orderNumber`, `items`, `source`, `totalUnits`, `regularSubtotal`, `discount`, `finalTotal`) cannot change after creation; timestamps strictly equal `request.time`.
7. **Server-Side Admin Gate**: The discreet footer dot triggers a username/password gate verified exclusively server-side (`server.ts`) via `scrypt` + `timingSafeEqual` and IP rate limiting (no hardcoded credentials in client or server code), returning an in-memory Bearer token. Real database mutations remain enforced by Firebase Auth + Firestore Security Rules.
8. **Default Deny**: Every unmatched path denies all read and write operations.

## 2. Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Anonymous Game Create**: Unauthenticated user posts valid game to `/games/hacked-1`.
2. **Unverified Admin Email Spoof**: Signed-in user with `email: "kakashigabriel2013@gmail.com"` and `email_verified: false` tries to create `/games/spoof-1`.
3. **Non-Admin Order Read/List**: Public or non-admin user tries `get` or `list` on `/orders`.
4. **Order Status Forgery on Create**: Public user creates an order with `status: "concluido"`.
5. **Order Shadow Field Injection**: Public user creates an order with extra field `isPaid: true`.
6. **Order Total Inversion**: Public user creates an order with `finalTotal: 999, regularSubtotal: 100`.
7. **Order Empty/Oversized Items**: Public user creates an order with `items: []` or `items.size() > 50`.
8. **Order Number Spoofing**: Public user creates an order with `orderNumber: "FREE-ORDER"`.
9. **Order Snapshot Tampering**: Admin tries to update `items` or `finalTotal` on an existing order.
10. **Invalid Product Code**: Admin creates game with `code: "bad code$!"` or length > 24.
11. **ID Poisoning Attack**: Attacker creates document at `/orders/<150-char-id>` or `/orders/bad$id`.
12. **Fake Client Timestamp**: Public user creates order with `createdAt: Timestamp(2020-01-01)`.
