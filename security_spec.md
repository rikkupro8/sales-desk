# Security Specification — Sales Desk Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`sales`, `expenses`, `workers`, `pays`) belongs strictly to `userId`, verified by `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. `ownerId` on every document must equal `userId` and `request.auth.uid`, and is immutable after creation.
3. `createdAt` must equal `request.time` on creation and remain immutable on updates; `updatedAt` must equal `request.time` on creation and updates.
4. All document IDs (`userId`, `saleId`, `expenseId`, `workerId`, `payId`) and `wid` must match `^[a-zA-Z0-9_\-]+$` with length `1..128`.
5. All numeric financial fields (`qty`, `price`, `cost`, `amount`, `salary`) are strictly typed as `number` with domain bounds (`qty > 0`, `amount > 0`, `price >= 0`, `cost >= 0`, `salary >= 0`).
6. All string fields enforce explicit `minLength`/`maxLength` boundaries and date strings enforce `^\d{4}-\d{2}-\d{2}$`.
7. Shadow/unknown fields are rejected via `keys().hasAll(...) && keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Cross-Tenant Read**: User B attempts `get` or `list` on `/users/userA/sales`.
2. **Cross-Tenant Write**: User B attempts `create` on `/users/userA/sales/s1` with `ownerId: "userB"`.
3. **Unverified Email**: Authenticated user with `email_verified: false` attempts to create `/users/userA/sales/s1`.
4. **Shadow Field Injection (Create)**: User A creates `/users/userA/sales/s1` with extra field `isAdmin: true`.
5. **Shadow Field Injection (Update)**: User A updates `/users/userA/sales/s1` adding `approvedBy: "system"`.
6. **OwnerId Mutation**: User A updates `/users/userA/sales/s1` changing `ownerId` to `"userB"`.
7. **Timestamp Forgery (Create)**: User A creates `/users/userA/expenses/e1` with backdated client `createdAt`.
8. **CreatedAt Mutation (Update)**: User A updates `/users/userA/expenses/e1` modifying `createdAt`.
9. **Path ID Poisoning**: User A creates `/users/userA/workers/bad$id..1500chars` violating `isValidId`.
10. **Negative / Zero Amount Exploit**: User A creates `/users/userA/expenses/e1` with `amount: -500` or `qty: 0`.
11. **Oversized String DoS**: User A creates `/users/userA/sales/s1` with 5,000-character `item` string.
12. **Malformed Date Injection**: User A creates `/users/userA/pays/p1` with `date: "2026/12/12"` instead of `YYYY-MM-DD`.
