# SaaS Multi-Tenant Multi-App Identity Platform — Contract Consistency Verification Repo

English | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md)

SaaS Multi-Tenant Multi-App Identity Platform contract consistency verification repo (`saas-identity-platform-contract-test`) — one-line system positioning (TBD).

This repository is the runnable companion project for the case of "(book info TBD)" (TBD) and serves as the **source of truth** for the book's code blocks.

## Quick Start

```bash
# Prerequisites: node + npm (all dependencies go through npmmirror)
npm install --registry=https://registry.npmmirror.com                    # Install dependencies
node scripts/check_ssot_coverage.mjs    # L2 SSOT coverage check
npx --no tsc --noEmit                   # L3 types
npx --no vitest run                     # L4 contract tests
```

## Features

Describe the core features point by point (see `docs/functions/function-tree.md`).

## Tech Stack

| Technology | Version |
| :--- | :--- |
| vitest / TypeScript | See package.json for versions (pinned) |

> Dependency versions match `version_lock` in `version-lock.json`; no libraries outside the lock are introduced.

## Companion Books and Chapter Mapping

| Chapter | Topic | Source Files |
| :--- | :--- | :--- |
| (TBD) | | |

## Quick Links

- [CLAUDE.md](CLAUDE.md) — Development conventions and coding standards
- 系统架构.md (docs/ARCHITECTURE.md not yet created) — Structure / Boundaries / Data Flow / Decisions
- [功能规格.md](docs/functions/function-tree.md) — Feature names, descriptions, and acceptance criteria
- Future Development Plan (PLAN.md not yet created) — TODOs and iteration roadmap
- Changelog (CHANGELOG.md not yet created) — Version change history
