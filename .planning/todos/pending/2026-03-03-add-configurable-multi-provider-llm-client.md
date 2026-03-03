---
created: 2026-03-03T05:28:39.411Z
title: Add configurable multi-provider LLM client
area: general
files:
  - packages/server/src/llm/orchestrator.ts
  - packages/server/src/env.ts
  - packages/server/src/__tests__/orchestrator.test.ts
---

## Problem

The LLM orchestrator is hardcoded to Anthropic Claude. Need to support OpenAI, Anthropic, and Google Gemini as interchangeable providers, selectable via a single environment variable (e.g. `LLM_PROVIDER=anthropic|openai|gemini`). This allows switching providers without code changes for cost, quality, or latency experimentation.

## Solution

- Define an LLM client interface/adapter with a common streaming contract (async iterable of text deltas)
- Implement three adapters: OpenAI (GPT-4o), Anthropic (Claude Sonnet), Gemini
- `LLM_PROVIDER` env var selects which adapter to instantiate; corresponding API key env var must be set
- Orchestrator consumes the adapter interface, not a specific SDK — sentence boundary logic stays unchanged
- Each adapter gets its own test file validating stream shape, error handling
- Orchestrator tests use the adapter interface (not SDK-specific mocks)
- Keep it clean: one file per adapter, shared interface, factory function
