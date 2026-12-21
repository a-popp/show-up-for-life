# Show Up For Life project rules

<!-- BEGIN MANAGED WORKSPACE BLOCK v1 -->

## Unified workspace control plane

This repository is part of the `E:\Developer` unified agentic workspace. The root control plane lives in `E:\Developer\.devin`; this block and the portable `.devin/hooks/pre_tool_guard.py` copy are generated artifacts. Update the root canon and regenerate instead of hand-editing this managed block.

Precedence: this repository's `AGENTS.md` and project-specific `.devin` configuration own project architecture and workflow. The workspace layer contributes universal safety rules and routing context; it does not replace product, Unity, or upstream project instructions.

Universal safety rules:

- Never commit, print, expose, copy, or casually read real secrets, dotenv files, private keys, certificates, credential stores, machine-local MCP files, or token-bearing KitWright URLs.
- Do not perform destructive filesystem operations, git-history rewriting or force pushes, cloud/email/DNS mutations, domain purchases, real email sends, or repository publishing without explicit user approval for that action.
- Treat hooks and permission rules as guardrails, not proof of security. Use least-privilege credentials and prefer OAuth or project-scoped configuration over static broadly-scoped tokens.
- Do not claim verification that was not performed. If Unity, Blender, MCP services, tests, or external systems are unavailable, report that directly.
- Keep generated or managed files synchronized through `E:\Developer\.devin\scripts\generate_workspace_shims.py` and validate drift with `E:\Developer\.devin\scripts\validate_workspace.py`.
- External-service integrations are project opt-in and registry-driven. The authoritative catalog is `E:\Developer\.devin\workspace\integrations.json`; generated `.devin/mcp_config.json`, exact MCP permissions, `disabledTools`, and `.devin/guard-policy.json` must not be hand-edited.
- `.devin/mcp_config.json` is committable only because it must remain free of secrets and machine-local paths. `.devin/mcp_config.local.json` is ignored and may contain machine-local launch paths or credentials; never print or commit it.

External repositories under `Git Repositories/external/` are upstream-owned. Their instructions apply only inside those repositories and must not be generalized into owned projects.

<!-- END MANAGED WORKSPACE BLOCK -->

- `design.md` is the authoritative product requirements source. Resolve conflicts in this order: user wellbeing/framing, trust and safety, privacy, ethical design, then other requirements.
- Never shame, surveil, penalize, or pressure users. No dark patterns, manipulative urgency, or sensitive inferences.
- Never commit, print, or expose secrets, real dotenv files, private keys, certificates, passwords, or tokens. Rotate exposed credentials before cleanup.
- Do not provision or mutate cloud/email resources, send real email, push to remote repositories, or perform destructive actions without explicit user approval.
- Minimize cost and operational complexity. Prefer the planned TypeScript/Next.js modular monolith, PostgreSQL, database-backed jobs/outbox, and simple DigitalOcean hosting over premature services.
- `NODE_ENV=production` means a production *build*, not a production *deployment*. Environment-sensitive behavior (database SSL, dev tooling, test hooks, external network calls) must key off `APP_ENV` (`development`/`test`/`production`), never off `NODE_ENV` alone.
- Use `/trace-requirements` before implementing product behavior, `/align-documentation` when documentation may diverge from implementation or before public/release transitions, and `/verify` before completion.
- Keep commits free of local machine paths, personal secrets, and private operational details.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
