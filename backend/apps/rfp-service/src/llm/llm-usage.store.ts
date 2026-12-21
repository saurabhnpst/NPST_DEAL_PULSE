import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { RedisConfig } from '../config/redis.config';
import { LlmUsage } from './llm-json.client';

export interface LlmUsageTotals extends LlmUsage {
  calls: number;
}

/** Counters and finished answers, shared by all jobs and kept across restarts. */
export abstract class LlmUsageStore {
  /** Counts one HTTP call for the RFP and returns the new count. */
  abstract countCall(rfpId: string): Promise<number>;
  /** Gives back a counted call that was not made. */
  abstract uncountCall(rfpId: string): Promise<void>;
  abstract addUsage(rfpId: string, usage: LlmUsage): Promise<LlmUsageTotals>;
  abstract readAnswer(key: string): Promise<string | null>;
  abstract saveAnswer(key: string, answer: string): Promise<void>;
  /** Milliseconds until the provider may be called again; 0 when it may be called now. */
  abstract pauseLeft(provider: string): Promise<number>;
  abstract pause(provider: string, ms: number): Promise<void>;
}

const PREFIX = 'dealpulse:rfp-ai';
const DAY_SECONDS = 24 * 60 * 60;

@Injectable()
export class RedisLlmUsageStore extends LlmUsageStore implements OnModuleDestroy {
  private readonly logger = new Logger(RedisLlmUsageStore.name);
  private readonly redis: Redis;

  constructor(configService: ConfigService) {
    super();
    const { host, port, password, tls } = configService.getOrThrow<RedisConfig>('redis');
    // connects on first use, so nothing is opened while AI is off
    this.redis = new Redis({
      host, port, password, lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 5_000,
      ...(tls ? { tls: { rejectUnauthorized: true } } : {}),
    });
    this.redis.on('error', () => this.logger.warn('Redis is unavailable; AI calls are paused'));
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }

  async countCall(rfpId: string): Promise<number> {
    const key = `${PREFIX}:calls:${rfpId}`;
    const result = await this.redis.multi().set(key, 0, 'EX', DAY_SECONDS, 'NX').incr(key).exec();
    const count = Number(result?.[1]?.[1]);
    if (!Number.isInteger(count)) throw new Error('call count unavailable');
    return count;
  }

  async uncountCall(rfpId: string): Promise<void> {
    await this.redis.decr(`${PREFIX}:calls:${rfpId}`);
  }

  async addUsage(rfpId: string, usage: LlmUsage): Promise<LlmUsageTotals> {
    const key = `${PREFIX}:usage:${rfpId}`;
    await this.redis.multi()
      .hincrby(key, 'promptTokens', usage.promptTokens)
      .hincrby(key, 'completionTokens', usage.completionTokens)
      .hincrbyfloat(key, 'costUsd', usage.costUsd)
      .expire(key, DAY_SECONDS)
      .exec();
    const [totals, calls] = await Promise.all([this.redis.hgetall(key), this.redis.get(`${PREFIX}:calls:${rfpId}`)]);
    return {
      calls: Number(calls ?? 0),
      promptTokens: Number(totals.promptTokens ?? 0),
      completionTokens: Number(totals.completionTokens ?? 0),
      costUsd: Number(totals.costUsd ?? 0),
    };
  }

  readAnswer(key: string): Promise<string | null> {
    return this.redis.get(`${PREFIX}:answer:${key}`);
  }

  async saveAnswer(key: string, answer: string): Promise<void> {
    await this.redis.set(`${PREFIX}:answer:${key}`, answer, 'EX', DAY_SECONDS);
  }

  async pauseLeft(provider: string): Promise<number> {
    return Math.max(0, await this.redis.pttl(`${PREFIX}:pause:${provider}`));
  }

  async pause(provider: string, ms: number): Promise<void> {
    await this.redis.set(`${PREFIX}:pause:${provider}`, '1', 'PX', Math.max(1, Math.ceil(ms)));
  }
}
