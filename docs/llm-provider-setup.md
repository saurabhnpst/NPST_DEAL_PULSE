# AI help with RFPs: setup and rules (RFP Service)

AI only suggests. Sales reviews every AI value, and the text rules do the work when AI is off, slow or failing.

## Choose a provider

Set `LLM_PROVIDER` in `backend/apps/rfp-service/.env` and restart the RFP Service.

| `LLM_PROVIDER` | What it does | Which RFPs may be read |
|---|---|---|
| `openrouter` (default) | A **free** model on openrouter.ai | Only the synthetic test RFPs |
| `ollama` | A model on the same machine | Any, because nothing leaves the machine |
| `disabled`, or any unknown value | No AI; text rules and manual entry | None |

### OpenRouter

1. Put the key in `OPENROUTER_API_KEY`. Never commit it, log it or paste it in a chat.
2. Set `OPENROUTER_MODEL` to a free model, and optionally up to two more in `OPENROUTER_FALLBACK_MODELS` for when it is busy. Each id must end in `:free`; anything else keeps AI off. No paid fallback is ever sent, the maximum price in each request is 0, and AI switches itself off if a cost is reported.
3. Outside production, set `OPENROUTER_SYNTHETIC_E2E_ENABLED=true` while testing and `false` afterwards. With `NODE_ENV=production`, `OPENROUTER_PRIVACY_REVIEWED=true` is needed instead, after NPST has approved it.

**Model in use (20 December 2026): `scaledown/toolcall:free`.** It keeps nothing, and it only answers by filling in a form we send as a tool, so it needs `OPENROUTER_TOOL_ANSWERS=true`.
GLM-5.3 and Gemma 4 also work (with `OPENROUTER_TOOL_ANSWERS=false`), but their free hosts refused almost every request when tested.

`OPENROUTER_ZDR=true` allows only hosts that keep nothing. `OPENROUTER_DATA_COLLECTION=deny` excludes hosts that collect prompts.
Models without JSON schema support (for example the free Gemma models) need `OPENROUTER_JSON_SCHEMA=false`.

**Real RFPs are blocked in code.** Before each call, every page is compared with the fingerprints in `src/llm/synthetic-rfp.allowlist.ts`.
One unknown or changed page stops the call. File names do not count.
To allow a new synthetic RFP, add the fingerprints that `scripts/workflow-validation/read-rfp.ts` prints.

### Ollama

Install Ollama, download a model and set `OLLAMA_MODEL`. The address must be on the same machine, and Ollama "cloud" models are refused.
This path has been tested with a mock only: no local model has been installed.

## Switches and limits

| Variable | Default | Meaning |
|---|---|---|
| `RFP_AI_FIELDS_ENABLED` | `true` | Auto-fill of lead and synopsis fields |
| `RFP_AI_REQUIREMENTS_ENABLED` | `true` | Finding requirements |
| `RFP_AI_PRODUCT_SUGGESTIONS_ENABLED` | `false` (`true` in `.env.example`) | Matching requirements to catalogue products; better once products have descriptions |
| `LLM_MAX_CALLS_PER_RFP` | `15` | Calls one RFP may make in 24 hours; retries count |
| `LLM_MAX_INPUT_TOKENS` / `LLM_MAX_OUTPUT_TOKENS` | `20000` / `24000` | Size of one request and its answer |
| `LLM_JOB_TIME_LIMIT_MS` | `300000` | Time for all AI calls of one job; the rest uses text rules |
| `OPENROUTER_TIMEOUT`, `OPENROUTER_MAX_RETRIES` | `120000`, `2` | Per attempt, and how often to retry |
| `RFP_REQ_CHUNK_CHARS` | `12000` (45000 in `.env.example`) | RFP text per call; larger means fewer calls |

- **Rate limits:** a retry waits as long as OpenRouter asks. If that is over a minute (the daily limit), the call stops and no RFP calls the provider until the limit resets.
- **Job retries:** a finished answer is kept in Redis for 24 hours under the RFP and prompt, so a retried job does not ask again. The answer contains excerpts of the RFP.
- **If Redis is down**, the limits cannot be kept, so no call is made.

## From RFP to lead

1. **Read the PDF:** pdf.js reads normal pages. A page without text is drawn by pdf.js and read by tesseract.js. Both come with `npm install`; OCR knows English. The Poppler and Tesseract programs are used only if `POPPLER_BINARY_PATH` and `TESSERACT_BINARY_PATH` are set.
2. **Fill the fields:** AI fills the tender fields and the lead fields (company, two contacts, website, address, timeline, volume). The lead fields are listed in `src/field-mapping/lead-fields.ts`. Text rules fill some of what AI did not find.
3. **Map the products:** the requirement list starts by itself on the new-lead form. AI matches each requirement to a catalogue product. Without AI, a requirement that names a product gets that product. The products fill the empty product fields.
4. **Review and save:** see below. Text that Sales typed is never replaced.

## Review by Sales

- **Fields:** an AI value must be written in the RFP word for word; otherwise it is dropped. The page and the quote are looked up by our code, not taken from the AI. Sales accepts or clears each AI-filled field. The portal does not save a lead before that, and the RFP Service refuses to submit the synopsis (409). A draft can be saved.
- **Products:** Sales accepts or rejects each product that filled a field; the portal does not save the lead before that.
- **Requirements:** one found by AI reaches Pre-Sales only after Sales chooses a product or "Keep, no product". Requirements found by the text rules work as before.
- **When AI is off or fails**, the portal says why and that text rules were used.

## Logs

Each answer logs the provider, model, purpose, RFP id, tokens and cost, plus the RFP's total for the last 24 hours (`AI usage …`).
RFP text, prompts, answers and keys are never logged.

## Code

Business code uses `LlmJsonClient` only. `GuardedLlmClient` implements it and applies every rule above before a provider is called.
To add a provider, extend `LlmProviderClient`, say whether it sends data out (`sendsDataOut`), and add it to `createProvider` in `llm.module.ts`.

## Testing

- Unit tests use a fake AI: `npm run test:rfp` in `backend/`. No test calls a provider.
- Portal and workflow, with the stack running (from `backend/`):
  - `AI=on|blocked|off node scripts/workflow-validation/portal-ai-review.mjs <run folder>`
  - `AI=on node scripts/workflow-validation/workflow-api.mjs <run folder>` (leave `AI` out when AI is off)
- Accuracy against known answers, for the five synthetic RFPs: `node scripts/workflow-validation/rfp-accuracy.mjs`. On 20 December 2026: 40 of 42 fields right, none invented.
- `AI=on` makes real calls with the synthetic RFP and uses the free daily limit.
