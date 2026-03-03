---
created: 2026-03-03T05:16:27.558Z
title: Migrate LLM from OpenAI to Anthropic Claude
area: general
files:
  - packages/server/src/llm/orchestrator.ts
  - packages/server/src/session/session.ts
  - packages/server/src/env.ts
  - packages/server/package.json
---

## Problem

The voice tutor currently uses OpenAI GPT-4o for conversation generation. Want to switch to Anthropic Claude as the LLM provider.

## Solution

Swap `openai` SDK for `@anthropic-ai/sdk`. Key changes:
- Orchestrator: system prompt becomes top-level `system` param (not a message), stream tokens from `content_block_delta` events, `max_tokens` required
- Session: construct `Anthropic` client instead of `OpenAI`
- Env: rename `OPENAI_API_KEY` to `ANTHROPIC_API_KEY`
- Tests: update mocks to Anthropic stream shape, rename env stubs
- Model: `claude-sonnet-4-6`

Full plan at `.claude/plans/soft-zooming-goose.md`.
