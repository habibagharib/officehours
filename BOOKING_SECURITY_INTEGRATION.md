# Booking Security Integration

The following middleware is available:

- `requireAuth` from `src/middleware/auth.middleware.js`
- `requireRole` from `src/middleware/role.middleware.js`
- `requireBookingOwner` from `src/middleware/ownership.middleware.js`

## Booking permissions

| Action | Required security |
|---|---|
| Create booking | Authentication + STUDENT role |
| List student's bookings | Authentication + STUDENT role + filter by req.user.id |
| View own booking | Authentication + booking ownership |
| Cancel own booking | Authentication + booking ownership |
| Confirm booking | Authentication + STAFF role |
| Complete booking | Authentication + STAFF role |

## Integration requirements

- Use `req.user.id` as the authenticated student's ID.
- Never trust a student ID supplied in the request body.
- Apply `requireBookingOwner` to individual student booking viewing and cancellation routes.
- The ownership middleware expects the booking ID in `req.params.id`.
- Filter student booking lists in the database using the authenticated user's ID.
- Enforce ownership in cancellation database queries as an additional safeguard.
- Apply staff assignment restrictions where required by the business rules.
- Run the security tests again after integrating the booking routes.

The existing ownership middleware has been independently tested against PostgreSQL. Actual booking route integration remains pending.