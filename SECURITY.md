# Security Policy

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting / Security Advisories for this repository. Do not publish exploit details or credentials in a public issue.

## Secret handling

- Never commit API keys, wallet seed phrases, private keys, access tokens, passwords, or production customer data.
- Supply provider credentials through environment variables or a dedicated secret store; do not place them in source files, examples, screenshots, or committed configuration.
- Treat any credential exposed in a public commit as compromised: revoke or rotate it first, then remove the current copy and assess the reachable Git history.
- Removing a credential from the current working tree does not remove it from old commits. History rewrites and force-pushes require explicit repository-owner approval.

## Automated checks

The CI workflow runs Gitleaks against all fetched branches and reachable commit history. The scanner binary is pinned to a release and verified against the publisher's SHA-256 checksum.

The repository contains one narrowly scoped .gitleaksignore fingerprint for a well-known Hardhat local-development account key that appeared in an inherited upstream test fixture. It is not a production credential and must never be funded or used outside isolated local tests. The current test fixture no longer contains that value. The allowlist is limited to the exact historical commit, path, rule, and line fingerprint; do not add broad pattern or path exclusions.

Dependency audit, build, typecheck, and cross-platform tests are separate quality gates. A passing secret scan does not imply that the dependency or runtime security review has passed.
