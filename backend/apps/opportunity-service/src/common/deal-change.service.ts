import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Opportunity } from '../entities/opportunity.entity';
import { OpportunityActivity } from '../entities/opportunity-activity.entity';
import { OpportunityEventPublisher } from '../events/opportunity-event.publisher';
import { OpportunitiesService } from '../opportunities/opportunities.service';
import { OpportunityResponse } from '../opportunities/opportunity.mapper';

/** What changed: one line for the deal's History and the outbox event to write with it. */
export interface DealChange {
  summary: string;
  event: string;
}

/** Changes one deal without moving its stage: lock the row → check and change it → write History and event. */
@Injectable()
export class DealChangeService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly opportunities: OpportunitiesService,
    private readonly events: OpportunityEventPublisher,
  ) {}

  /** `work` edits the locked deal; returning null means nothing changed and nothing is saved. */
  async change(
    id: string,
    actorId: number | undefined,
    work: (opp: Opportunity) => DealChange | null,
  ): Promise<OpportunityResponse> {
    const { id: pk } = await this.opportunities.findEntity(id);
    await this.dataSource.transaction(async (manager) => {
      const opp = await manager.getRepository(Opportunity).findOne({ where: { id: pk }, lock: { mode: 'pessimistic_write' } });
      if (!opp) throw new NotFoundException('Opportunity not found');
      const done = work(opp);
      if (!done) return;
      if (actorId != null) opp.lastModifiedByUserId = String(actorId);
      await manager.save(opp);
      await this.record(manager, opp, done, actorId);
    });
    return this.opportunities.findOne(pk);
  }

  private async record(manager: EntityManager, opp: Opportunity, done: DealChange, actorId?: number): Promise<void> {
    await manager.save(
      manager.create(OpportunityActivity, {
        opportunityId: opp.id,
        activityKind: 'System',
        summary: done.summary,
        withParty: null,
        occurredAt: new Date(),
        actorUserId: actorId != null ? String(actorId) : null,
        actorLabel: null,
      }),
    );
    await this.events.publishInTransaction(manager, done.event, opp.id, { publicId: opp.publicId });
  }
}
