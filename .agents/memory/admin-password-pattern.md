---
name: Admin password pattern for protected endpoints
description: How admin authentication is implemented across Vercel API endpoints.
---

## Pattern
`process.env.ADMIN_PASSWORD` is checked in every admin handler via a shared `checkAdmin(req)` helper.

Password can be supplied two ways:
1. `X-Admin-Password: <value>` request header
2. `adminPassword` field in the JSON request body

Both are supported so the dashboard UI can use the body and curl/scripts can use the header.

**Why:** Vercel serverless functions are stateless — no sessions. A simple env-var password check is the lightest-weight admin gate that works across all invocations without a database round-trip for auth.

**How to apply:** Any new admin-only endpoint must import and call `checkAdmin(req)` before touching data, and return 401 if it fails. The ADMIN_PASSWORD env var must be set in both Replit secrets (dev) and Vercel environment variables (prod).
