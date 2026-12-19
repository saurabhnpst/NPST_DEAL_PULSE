import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ConfirmedRequirementForAssignmentDto } from './confirmed-requirement.dto';
import { ConfirmedRequirementsService } from './confirmed-requirements.service';

/**
 * Downstream pull API for Assignment Service (and gateway when wired).
 * Path matches assignment-service `HttpRfpClient` (`/api/v1/rfp/opportunities/:opp/requirements`).
 */
@ApiTags('RFP requirements & AI mapping')
@Controller('rfp/opportunities')
export class OpportunityRequirementsController {
  constructor(private readonly confirmed: ConfirmedRequirementsService) {}

  @Get(':opportunityId/requirements')
  @ApiOperation({
    summary: 'Sales Manager–reviewed requirements for an opportunity (Assignment Service intake)',
  })
  @ApiParam({ name: 'opportunityId', description: 'Opportunity public id (OPP-YYYY-NNNNN)' })
  listForOpportunity(
    @Param('opportunityId') opportunityId: string,
  ): Promise<ConfirmedRequirementForAssignmentDto[]> {
    return this.confirmed.forOpportunity(opportunityId);
  }
}