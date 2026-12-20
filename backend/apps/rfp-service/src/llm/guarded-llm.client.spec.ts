import { SYNTHETIC_UNIFIED_PAYMENTS_PAGE_TEXT } from '../field-mapping/synthetic-unified-payments.fixture';
import { GuardedLlmClient } from './guarded-llm.client';
import { LlmJsonRequest, LlmJsonResult, LlmProviderClient, LlmProviderRequest, LlmUsage } from './llm-json.client';
import { LlmLimitsConfig } from './llm-limits.config';
import { LlmRateLimitedError, LlmUnavailableError } from './llm.errors';
import { LlmUsageStore, LlmUsageTotals } from './llm-usage.store';

/** The fixture leaves out the last line of the PDF; the check needs the whole page. */
const PAGE = `${SYNTHETIC_UNIFIED_PAYMENTS_PAGE_TEXT} Synthetic scenario only. Product associations are test hypotheses, not verified NPST product capabilities.`;
const SYNTHETIC = [{ pageNumber: 1, text: PAGE }];
const REAL = [{ pageNumber: 1, text: 'Tender of a real customer: CONFIDENTIAL-RFP-TEXT' }];
const LIMITS: LlmLimitsConfig = {
  maxCallsPerRfp: 3, maxInputTokens: 1_000, maxOutputTokens: 500, jobTimeLimitMs: 60_000,
  features: { fields: true, requirements: true, suggestions: false },
};

class MemoryStore extends LlmUsageStore {
  calls = new Map<string, number>();
  answers = new Map<string, string>();
  pausedMs = 0;
  async countCall(id: string) { const n = (this.calls.get(id) ?? 0) + 1; this.calls.set(id, n); return n; }
  async uncountCall(id: string) { this.calls.set(id, (this.calls.get(id) ?? 1) - 1); }
  async addUsage(id: string, u: LlmUsage): Promise<LlmUsageTotals> { return { ...u, calls: this.calls.get(id) ?? 0 }; }
  async readAnswer(key: string) { return this.answers.get(key) ?? null; }
  async saveAnswer(key: string, answer: string) { this.answers.set(key, answer); }
  async pauseLeft() { return this.pausedMs; }
  async pause(_provider: string, ms: number) { this.pausedMs = ms; }
}

class FakeProvider extends LlmProviderClient {
  readonly name = 'fake';
  requests: LlmProviderRequest[] = [];
  constructor(readonly sendsDataOut: boolean, private readonly answer: () => Promise<LlmJsonResult>) { super(); }
  isConfigured() { return true; }
  modelId() { return 'fake/model:free'; }
  maxInputChars() { return null; }
  async completeJson(request: LlmProviderRequest) {
    await request.onAttempt?.();
    this.requests.push(request);
    await request.onUsage?.({ promptTokens: 10, completionTokens: 5, costUsd: 0 }, 'fake/model:free');
    return this.answer();
  }
}

const ok = async (): Promise<LlmJsonResult> => ({ data: { ok: true }, model: 'fake/model:free' });
function build(answer = ok, sendsDataOut = true) {
  const provider = new FakeProvider(sendsDataOut, answer);
  const store = new MemoryStore();
  return { provider, store, llm: new GuardedLlmClient(provider, store, LIMITS) };
}
const request = (user = 'prompt', pages = SYNTHETIC, rfpId = 'rfp-1'): LlmJsonRequest => ({
  system: 's', user, maxTokens: 9_999, context: { rfpId, purpose: 'fields', pages, deadlineAt: Date.now() + 60_000 },
});

describe('GuardedLlmClient', () => {
  it('sends only known synthetic RFPs out; a real one is blocked before any call', async () => {
    const { llm, provider, store } = build();
    const edited = [{ pageNumber: 1, text: `${PAGE} Real Bank` }];
    for (const pages of [REAL, [...SYNTHETIC, ...REAL], [], edited]) {
      await expect(llm.completeJson(request('p', pages))).rejects.toMatchObject({ code: 'LLM_RFP_NOT_ALLOWED' });
    }
    expect(provider.requests).toHaveLength(0);
    expect(store.calls.size).toBe(0);
    await expect(llm.completeJson(request())).resolves.toMatchObject({ data: { ok: true } });
  });

  it('a model on this machine may read any RFP', async () => {
    await expect(build(ok, false).llm.completeJson(request('p', REAL))).resolves.toMatchObject({ data: { ok: true } });
  });

  it('a job retry reuses the finished answer; another RFP or prompt does not', async () => {
    const { llm, provider } = build();
    await llm.completeJson(request());
    await llm.completeJson(request());
    expect(provider.requests).toHaveLength(1);
    await llm.completeJson(request('other prompt'));
    await llm.completeJson(request('prompt', SYNTHETIC, 'rfp-2'));
    expect(provider.requests).toHaveLength(3);
  });

  it('stops at the call limit of the RFP, without affecting other RFPs', async () => {
    const { llm, provider, store } = build();
    for (const p of ['a', 'b', 'c']) await llm.completeJson(request(p));
    await expect(llm.completeJson(request('d'))).rejects.toMatchObject({ code: 'LLM_CALL_LIMIT' });
    expect(provider.requests).toHaveLength(3);
    expect(store.calls.get('rfp-1')).toBe(3);
    await expect(llm.completeJson(request('d', SYNTHETIC, 'rfp-2'))).resolves.toBeDefined();
  });

  it('after a rate limit, the next calls wait without contacting the provider', async () => {
    const { llm, provider, store } = build(async () => { throw new LlmRateLimitedError(3_600_000); });
    await expect(llm.completeJson(request('a'))).rejects.toMatchObject({ code: 'LLM_RATE_LIMITED' });
    expect(store.pausedMs).toBe(3_600_000);
    await expect(llm.completeJson(request('b'))).rejects.toMatchObject({ code: 'LLM_RATE_LIMITED' });
    expect(provider.requests).toHaveLength(1);
  });

  it('caps the size of a request and of its answer', async () => {
    const { llm, provider } = build();
    await expect(llm.completeJson(request('x'.repeat(4_001)))).rejects.toMatchObject({ code: 'LLM_REQUEST_TOO_LARGE' });
    await llm.completeJson(request());
    expect(provider.requests[0].maxTokens).toBe(500);
  });

  it('respects the switch of each feature', async () => {
    const { llm, provider } = build();
    expect(llm.isConfigured('fields')).toBe(true);
    expect(llm.isConfigured('suggestions')).toBe(false);
    const off = request();
    off.context.purpose = 'suggestions';
    await expect(llm.completeJson(off)).rejects.toMatchObject({ code: 'LLM_NOT_CONFIGURED' });
    expect(provider.requests).toHaveLength(0);
  });

  it('makes no call when the counters cannot be read', async () => {
    const { llm, provider, store } = build();
    store.readAnswer = async () => { throw new Error('redis down'); };
    await expect(llm.completeJson(request())).rejects.toBeInstanceOf(LlmUnavailableError);
    expect(provider.requests).toHaveLength(0);
  });

  it('logs usage, but never the prompt, the RFP or the answer', async () => {
    const lines: string[] = [];
    const out = jest.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => { lines.push(String(chunk)); return true; });
    await build(async () => ({ data: { v: 'SECRET-ANSWER' }, model: 'm' })).llm.completeJson(request('SECRET-PROMPT'));
    out.mockRestore();
    const log = lines.join('');
    expect(log).toContain('promptTokens=10 completionTokens=5 costUsd=0');
    for (const secret of ['SECRET-ANSWER', 'SECRET-PROMPT', 'Northstar']) expect(log).not.toContain(secret);
  });
});
