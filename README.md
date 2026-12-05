# Show Up For Life

Show Up For Life is a planned responsive web application that helps people turn good intentions into safe, realistic in-person gatherings. The product requirements live in [`design.md`](design.md), which is the authoritative product specification.

## Current status

This repository now contains the **Phase 00 application foundation**, the **Phase 01 identity/privacy baseline**, and the **Phase 02 relationships/groups baseline**: email+password accounts with TOTP multi-factor authentication and passkeys as a primary sign-in credential, enforced email verification through a local dev-capture adapter, 18+ attestation and privacy consent capture, a public versioned privacy notice at `/privacy`, profile/time-zone management, session management, JSON data export, and self-service account deletion — plus mutual-only friendships (expiring friend codes, requests, opt-in email discovery), silent blocking with a documented governance exception (`docs/product/block-enforcement.md`), and groups with three visibility modes, roles, invitations, join requests, invite links, and owner succession/archival — plus the **Phase 03 core event engine**: one-off planned events with eight visibility levels (invitation-only through public), transitive invitations, host/co-host governance with succession mirroring groups, capacity and FIFO waitlists where undecided never holds a spot, automatic cutoff resolution, reschedule response resets, stranger join policies for public events, in-app notifications, and private non-blocking commitment-conflict warnings (`docs/product/event-permissions.md`). Matching and spontaneous events remain future work, and email delivery is local-only (no external provider). This repository does not provision cloud or email resources, and none should be created without explicit approval.

Much of the implementation and documentation is developed through AI-agent-assisted workflows under human direction and review. The documentation is written both for people working manually and for future agent sessions; agent guidance does not replace verification or human accountability.

The implementation direction is a TypeScript modular monolith using Next.js/React, Node, PostgreSQL, npm, DigitalOcean App Platform, and Mailgun for transactional email. DigitalOcean and Mailgun remain planning constraints, not deployed resources.

## Local requirements

- Node.js matching `.nvmrc` for application and npm tooling work
- Python matching `.python-version` for workspace validation hooks
- npm (bundled with Node)
- Docker Desktop/Compose for the standard local PostgreSQL service

## Application setup

1. Copy `.env.example` to `.env.local` manually. Never commit `.env.local`.
2. In `.env.local`, set a locally generated `POSTGRES_PASSWORD` and a high-entropy `BETTER_AUTH_SECRET` of at least 32 characters. Set `DATABASE_URL` to the matching local PostgreSQL connection string, including the local password in the connection string's user-info portion.
3. Install dependencies:

   ```bash
   npm ci
   ```

4. Start local PostgreSQL:

   ```bash
   npm run db:up
   ```

   Use `npm run db:ps` to inspect container status and `npm run db:logs` to inspect PostgreSQL logs.

5. Apply migrations:

   ```bash
   npm run db:migrate
   ```

6. Start the web application and, when needed, the worker in separate terminals:

   ```bash
   npm run dev
   npm run worker
   ```

   For a diagnostic single polling batch that exits afterward, use `npm run worker -- --once`.

### Product timing and rate-limit configuration

Approved product timing defaults and relationship/group rate limits are centralized in `src/server/config/product.ts`. They can be changed without code edits through optional, non-secret environment variables in `.env.local` or future deployment configuration:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PRODUCT_SPONTANEOUS_RESPONSE_DEFAULT_MINUTES` | `30` | Default host response window for spontaneous events |
| `PRODUCT_SPONTANEOUS_RESPONSE_MIN_MINUTES` | `10` | Minimum host-selectable response window |
| `PRODUCT_SPONTANEOUS_RESPONSE_MAX_MINUTES` | `120` | Maximum host-selectable response window |
| `PRODUCT_SPONTANEOUS_AVAILABILITY_DEFAULT_MINUTES` | `120` | Default spontaneous-availability duration |
| `PRODUCT_SPONTANEOUS_AVAILABILITY_MAX_MINUTES` | `720` | Maximum spontaneous-availability duration |
| `PRODUCT_THRESHOLD_LEAD_TIME_HOURS` | `24` | Standard minimum-threshold lead-time boundary |
| `PRODUCT_LIMIT_FRIEND_REQUESTS_PER_DAY` | `30` | Maximum friend requests one user may send per day |
| `PRODUCT_LIMIT_FRIEND_CODE_GENERATIONS_PER_DAY` | `10` | Maximum friend-code generations per user per day |
| `PRODUCT_LIMIT_FRIEND_CODE_REDEMPTIONS_PER_HOUR` | `10` | Maximum friend-code redemption attempts per user per hour (anti-brute-force) |
| `PRODUCT_LIMIT_GROUP_CREATIONS_PER_DAY` | `5` | Maximum groups one user may create per day |
| `PRODUCT_LIMIT_GROUP_INVITATIONS_PER_DAY` | `50` | Maximum group invitations one user may send per day |
| `PRODUCT_LIMIT_JOIN_REQUESTS_PER_DAY` | `20` | Maximum group join requests one user may submit per day |
| `PRODUCT_LIMIT_EVENT_CREATIONS_PER_DAY` | `10` | Maximum events one user may create per day |
| `PRODUCT_LIMIT_EVENT_INVITATIONS_PER_DAY` | `100` | Maximum event invitations one user may send per day |
| `PRODUCT_LIMIT_EVENT_JOIN_REQUESTS_PER_DAY` | `20` | Maximum event join requests one user may submit per day |

Blank or unset values use the defaults. Restart the application or worker after changing them. Values are validated as positive integers; the spontaneous response default must stay within its configured range, and the availability default must not exceed its maximum. Future event validation must also ensure that a response window closes before the event start time. For non-spontaneous events, threshold deadlines must occur at least the configured number of hours before the event start; events created with less lead time require the approved validation rule rather than a hidden exception.

Useful checks:

```bash
npm run lint
npm run typecheck
npm run format:check
npm test
npm run test:integration
npm run test:e2e
npm run build
```

Playwright browser installation may be required before the first E2E run:

```bash
npx playwright install chromium
```

## Workspace verification

After setting up the project-local tooling environment:

```bash
python -m venv .venv-tools
.venv-tools/Scripts/python -m pip install -r requirements-dev.txt  # Windows
# .venv-tools/bin/python -m pip install -r requirements-dev.txt   # Linux/macOS
.venv-tools/Scripts/pre-commit install
.venv-tools/Scripts/pre-commit run --all-files
python scripts/check_workspace.py --ci
python scripts/check_secrets.py --all
python -m unittest discover -s tests -v
```

On Linux/macOS, use `.venv-tools/bin/pre-commit` instead of `.venv-tools/Scripts/pre-commit`.

## Secret-handling rules

- Never commit real `.env` files, tokens, private keys, certificates, passwords, or connection strings.
- Use `.env.example` only for blank values and explicitly safe local placeholders.
- Do not paste secrets into chat, issues, pull requests, workflow files, or shell commands.
- If a secret may have leaked, rotate/revoke it first, then clean the repository history as needed. Deleting the file alone is not sufficient.

See [`docs/security/secrets.md`](docs/security/secrets.md) for the full policy.

## Important boundaries

- Do not provision DigitalOcean or Mailgun resources without explicit approval.
- Do not send real email during development; use Mailgun test mode and local inspection first.
- Treat availability, location, relationship, safety, and behavioral data as sensitive.
- Follow the product framing in `design.md`: no shaming, surveillance, dark patterns, or sensitive inferences.

## Key documentation

- Product requirements: [`design.md`](design.md)
- Product decision register: [`docs/product/open-decisions.md`](docs/product/open-decisions.md)
- Block-enforcement contract: [`docs/product/block-enforcement.md`](docs/product/block-enforcement.md)
- Target architecture: [`docs/architecture/target-architecture.md`](docs/architecture/target-architecture.md)
- CI/CD overview: [`docs/ci-cd/overview.md`](docs/ci-cd/overview.md)
- Future App Platform runbook: [`docs/ci-cd/app-platform.md`](docs/ci-cd/app-platform.md)
- GitHub hardening checklist: [`docs/security/github-hardening.md`](docs/security/github-hardening.md)
- Devin subagent guidance: [`docs/devin/subagents.md`](docs/devin/subagents.md)
