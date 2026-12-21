import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RFP_REQUIREMENT_QUEUE } from '../common/constants/rfp-requirement.constants';
import {
  RequirementMappingExecutionService,
  RequirementMappingQueuePayload,
} from '../requirements/requirement-mapping-execution.service';

@Processor(RFP_REQUIREMENT_QUEUE, { concurrency: 1 })
export class RequirementMappingProcessor extends WorkerHost {
  private readonly logger = new Logger(RequirementMappingProcessor.name);

  constructor(private readonly execution: RequirementMappingExecutionService) {
    super();
  }

  async process(job: Job<RequirementMappingQueuePayload>): Promise<void> {
    this.logger.log(`Requirement mapping job id=${job.id}`);
    await this.execution.execute(job.data);
  }
}
