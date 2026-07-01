# Enterprise Security Baseline

## Implemented in this MVP

- Strict security headers with `helmet`
- CSP restricted to same-origin assets and API calls
- `X-Request-Id` for request tracing
- API `no-store` cache headers
- JSON content-type enforcement for write methods
- In-memory API rate limiting for local/MVP deployments
- RBAC checks in backend services
- Prisma parameterized queries through ORM
- HTTP-only JWT session cookie for email/password login
- Attachment uploads restrict file type and file size
- PWA shell caches static assets only; `/api` responses are never cached by the service worker

## Required before production

- Replace demo `x-user-id` authentication with Microsoft Entra ID/OIDC or an enterprise session provider
- Rotate `JWT_SECRET` and keep it in a managed secret store
- Force HTTPS at the reverse proxy/load balancer
- Set `CORS_ORIGINS` to the real internal domains only
- Move rate limiting to Redis or an API gateway for multi-instance deployments
- Add centralized audit export and immutable log retention
- Add database backups, restore drills, monitoring, and alerting
- Add file upload malware scanning before enabling attachments
- Configure SMTP with TLS and monitor failed notification records
- Review data retention rules with the organization's compliance owner
