# GitHub hardening checklist

The repository is public. Treat every commit, issue, pull request, workflow log, wiki page, and release as public-facing.

## Current public-repository posture

Public repositories can use GitHub-native secret scanning, push protection, dependency review, and code scanning without GitHub Advanced Security. The project owner confirmed on 2026-11-28 that secret scanning/push protection, Dependabot alerts and security updates, private vulnerability reporting, and required checks are enabled. Rulesets have not been implemented yet, so the exact branch-protection behavior still needs review before production reliance. Local pre-commit scanning and CI gitleaks remain defense-in-depth even when GitHub-native controls are enabled.

The dependency-review action should now be available because the repository is public. If it still fails with `Forbidden`, inspect dependency-graph/security settings and the action error before merging further dependency changes. `npm audit` remains a local/CI vulnerability gate, but it is not a complete substitute for introduced-dependency and license review.

## Public-repository hardening checklist

- [ ] Scan full git history with the custom scanner and gitleaks.
- [ ] Rotate/revoke any credential that may ever have been exposed before cleaning history.
- [x] Confirm free public-repository secret scanning and push protection are enabled where available. User-confirmed 2026-11-28.
- [x] Confirm Dependabot alerts and security updates are enabled. User-confirmed 2026-11-28.
- [x] Enable private vulnerability reporting. User-confirmed 2026-11-28.
- [ ] Implement branch rulesets and document how they interact with the existing required checks.
- [x] Require pull-request review or at least required status checks before merge. Required checks user-confirmed 2026-11-28.
- [ ] Review issues, pull requests, wiki content, releases, and workflow logs for sensitive data.
- [ ] Confirm `LICENSE`, `SECURITY.md`, and public-facing documentation are accurate.
- [ ] Confirm no secrets, personal data, private hostnames, or private operational details exist in history.

## Actions hardening

- Keep top-level workflow permissions least-privilege, normally `contents: read`.
- Pin third-party and GitHub actions to full commit SHAs and update them deliberately.
- Use Dependabot cooldowns for routine version updates; do not intentionally delay security updates.
- Do not merge dependency updates that violate runtime, type-definition, database, or deployment-platform alignment.
- Never use `pull_request_target` for untrusted code execution.
- Do not print secrets or environment dumps in workflow logs.
- Use environments with approval rules before any production deployment.
- Create a least-privilege DigitalOcean token only when deployment is approved; store it in GitHub secrets rather than the repository.
- Keep deployment manual or gated until branch protections/checks are reliable.

## Static application security testing

No repository-owned CodeQL workflow file is included yet. At the time of this documentation alignment, GitHub default code scanning has been observed running dynamic CodeQL analysis for Python, JavaScript/TypeScript, and GitHub Actions on `main`; repository settings should still be manually confirmed. A minimal explicit workflow can be added later if customized paths, queries, or scan behavior are needed. Do not make the beta public without reviewing the resulting high/critical findings.

## Repository deletion and destructive actions

Do not delete the repository, rewrite public history, force-push, or mutate security settings through automation without explicit human approval. Rotation of exposed credentials always comes before cleanup.
