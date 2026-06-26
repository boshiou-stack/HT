# Security Specification - HealingTime (癒約時光)

## Data Invariants
1. **Appointments**: 
   - Cannot be created without enough points.
   - Cannot overlap for the same teacher.
   - `amount` and `points` must be positive.
   - `status` transitions: pending -> confirmed -> completed OR pending/confirmed -> cancelled.
2. **Reviews**:
   - Only possible for "completed" appointments.
   - Only one review per appointment.
   - `rating` must be between 1 and 5.
   - `clientId` must match the appointment's `clientId`.
3. **Transactions**:
   - System-generated only. Users should not be able to write directly to transactions.
4. **Users**:
   - Users can only edit their own profile.
   - `points` field is immutable via client-side writes (must use server logic).
   - `role` can only be changed by admins or via specific application logic (server-side).

## Identity & Roles
- **Client**: Standard user, can book services, pay points, and leave reviews.
- **Teacher (Healer)**: Service provider, can manage services and availability.
- **Admin**: Full access.
- **Server (Anonymous)**: Used for backend transactions. Must be able to perform balanced writes (e.g., deducting points and creating appointments simultaneously).

## The "Dirty Dozen" Payloads (Deny List)
1. **Identity Spoofing**: Client A tries to create a review with `clientId: ClientB`.
2. **Resource Poisoning**: User tries to set points to 1,000,000 on their own profile.
3. **Orphaned Write**: Creating a review for a non-existent appointment.
4. **State Shortcut**: Client tries to mark an appointment as `completed` without teacher confirmation.
5. **Double Review**: Creating two reviews for the same `appointmentId`.
6. **Denial of Wallet**: Creating 10,000 services with 1MB descriptions.
7. **Role Escalation**: Client tries to change their role to `admin`.
8. **Negative Points**: Booking a service and attempting to set points to -100.
9. **Unauthorized List**: Client A tries to list all `transactions` of Client B.
10. **Immutable Guard**: Trying to change `createdAt` on an existing appointment.
11. **PII Leak**: Unauthorized user trying to read `privateInfo` of another user (if implemented).
12. **Future Poisoning**: Setting an appointment `startTime` in the year 2099 without proper validation.

## Test Runner (Logic Verification)
We will verify these rules using the `firestore.rules` compiler and simulated payloads.
