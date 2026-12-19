#!/usr/bin/env bash
# Controlled LLM / extraction evaluation without live provider probes.
# Uses unit tests and rule-based fixtures only (synthetic data).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
export LLM_PROVIDER=disabled
export NODE_ENV=test
echo "== Rule-based field mapping =="
npm test -- apps/rfp-service/src/field-mapping/rule-based-extractor.spec.ts --passWithNoTests 2>&1 | tail -5
echo "== Disabled LLM client =="
npx jest -c jest.rfp.config.js disabled-llm.client.spec.ts 2>&1 | tail -5
echo "== Requirement extraction (no HTTP) =="
npm test -- apps/rfp-service/src/information-extraction/rfp-extraction-execution.service.spec.ts --passWithNoTests 2>&1 | tail -5
echo "Done — no external LLM calls made."