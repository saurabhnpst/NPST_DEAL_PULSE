# LLM provider setup (RFP Service)

Business code depends on `LlmJsonClient` only (`apps/rfp-service/src/llm/llm-json.client.ts`).

## Provider selection

| Variable | Values | Default |
|----------|--------|---------|
| `LLM_PROVIDER` | `openrouter`, `disabled` | `openrouter` |

- **`disabled`**: No outbound LLM calls; field/requirement mapping uses rule-based fallbacks and manual Sales Manager review.
- **`openrouter`**: Uses `OpenRouterClient` with settings in `openrouter.config.ts`.

## OpenRouter (when `LLM_PROVIDER=openrouter`)

See `backend/apps/rfp-service/.env.example`. Privacy gates are unchanged:

- `OPENROUTER_PRIVACY_REVIEWED=false` until formal NPST approval.
- `OPENROUTER_DATA_COLLECTION=deny` recommended.
- Production requires privacy review; non-production allows `OPENROUTER_SYNTHETIC_E2E_ENABLED=true` for synthetic E2E only.

## Adding another provider later

Implement `LlmJsonClient`, register in `llm.module.ts` factory behind a new `LLM_PROVIDER` value. Do not couple requirement or extraction services to HTTP clients directly.

## Testing

Use synthetic PDFs only. Do not depend on free-tier availability for release sign-off; validate persisted suggestions and catalogue compliance in the application workflow.

Offline evaluation (no provider HTTP):

```bash
./backend/scripts/llm-synthetic-eval.sh
```

Runs rule-based extractor tests, disabled-LLM client tests, and extraction service unit tests with `LLM_PROVIDER=disabled`.