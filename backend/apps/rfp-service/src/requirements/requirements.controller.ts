import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { SalesManagerGuard } from '../../../../libs/common/src/auth/sales-manager.guard';
import { optionalReviewerId, resolveReviewerId } from '../common/auth/reviewer-context';
import { ApplyFinalSelectionsService } from './apply-final-selections.service';
import { RequirementDecisionService } from './requirement-decision.service';
import { RequirementReviewService } from './requirement-review.service';
import { DecideRequirementDto, RequestRequirementMappingDto, RequirementReviewQueryDto } from './requirement.dto';

/**
 * RFP requirements: extraction runs, AI product/module suggestions and the Sales
 * Manager's decisions. Suggestions are advisory; nothing here creates a lead.
 * Starting a run and deciding need the Sales Manager role (SalesManagerGuard).
 */
@ApiTags('RFP requirements & AI mapping')
@Controller('rfps/:rfpId/requirements')
export class RequirementsController {
  constructor(
    private readonly review: RequirementReviewService,
    private readonly decisions: RequirementDecisionService,
    private readonly applySelections: ApplyFinalSelectionsService,
  ) {}

  @Post('extraction')
  @UseGuards(SalesManagerGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Queue requirement extraction + AI suggestions for a document version (latest by default)' })
  requestRun(
    @Param('rfpId', ParseUUIDPipe) rfpId: string,
    @Body() dto: RequestRequirementMappingDto,
    @Req() req: Request,
  ) {
    return this.review.requestRun(rfpId, dto.versionId, optionalReviewerId(req));
  }

  @Get()
  @ApiOperation({ summary: 'Latest run: requirements with AI suggestion and current Sales Manager decision' })
  getReview(@Param('rfpId', ParseUUIDPipe) rfpId: string, @Query() query: RequirementReviewQueryDto) {
    return this.review.review(rfpId, query.versionId);
  }

  @Get('final-selections')
  @ApiOperation({ summary: 'Products/modules the Sales Manager selected (for filling a lead)' })
  finalSelections(@Param('rfpId', ParseUUIDPipe) rfpId: string) {
    return this.review.finalSelections(rfpId);
  }

  @Post('apply-to-business')
  @UseGuards(SalesManagerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Apply Sales Manager product decisions to linked lead and opportunity (idempotent merge)',
  })
  applyToBusiness(@Param('rfpId', ParseUUIDPipe) rfpId: string, @Req() req: Request) {
    return this.applySelections.applyAsLeadOwner(rfpId, optionalReviewerId(req));
  }

  @Put(':requirementId/decision')
  @UseGuards(SalesManagerGuard)
  @ApiOperation({ summary: 'Accept, change, reject or clear the product/module for one requirement' })
  decide(
    @Param('rfpId', ParseUUIDPipe) rfpId: string,
    @Param('requirementId', ParseUUIDPipe) requirementId: string,
    @Body() dto: DecideRequirementDto,
    @Req() req: Request,
  ) {
    return this.decisions.decide(rfpId, requirementId, dto, resolveReviewerId(req));
  }

  @Get(':requirementId/history')
  @ApiOperation({ summary: 'Every decision on the requirement, newest first' })
  history(
    @Param('rfpId', ParseUUIDPipe) _rfpId: string,
    @Param('requirementId', ParseUUIDPipe) requirementId: string,
  ) {
    return this.decisions.history(requirementId);
  }
}
