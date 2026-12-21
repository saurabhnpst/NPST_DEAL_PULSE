import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  MethodNotAllowedException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,

  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PresalesGuard } from '../../../../libs/common/src/auth/role.guards';
import { SalesManagerGuard } from '../../../../libs/common/src/auth/sales-manager.guard';
import { CreateRfpDto } from '../dto/create-rfp.dto';
import { ListRfpsQueryDto } from '../dto/list-rfps-query.dto';
import { PaginatedRfpsResponseDto } from '../dto/paginated-rfps-response.dto';
import { UpdateRfpDto } from '../dto/update-rfp.dto';
import { Rfp } from '../entities/rfp.entity';
import { RfpsService } from './rfps.service';
import { SynopsisWorkflowService } from './synopsis-workflow.service';
import { LeadRfpOpportunityBridgeService } from '../requirements/lead-rfp-opportunity-bridge.service';
import { AttachLeadOpportunityDto } from '../dto/attach-lead-opportunity.dto';

@ApiTags('RFPs')
@ApiBearerAuth()
@Controller('rfps')
export class RfpsController {
  constructor(
    private readonly rfpsService: RfpsService,
    private readonly synopsis: SynopsisWorkflowService,
    private readonly leadOppBridge: LeadRfpOpportunityBridgeService,
  ) {}

  @Post(':rfpId/accept')
  @UseGuards(PresalesGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pre-Sales accepts the RFP synopsis → opportunity created and linked' })
  accept(
    @Param('rfpId', ParseUUIDPipe) rfpId: string,
    @Body() body: { presalesOwnerId?: string },
    @Headers('x-user-id') actorId?: string,
  ) {
    return this.synopsis.accept(rfpId, body?.presalesOwnerId, actorId);
  }

  @Post(':rfpId/return')
  @UseGuards(PresalesGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pre-Sales returns the RFP synopsis to Sales (note required)' })
  returnToSales(@Param('rfpId', ParseUUIDPipe) rfpId: string, @Body() body: { note?: string }) {
    return this.synopsis.returnToSales(rfpId, body?.note ?? '');
  }

  @Post()
  @UseGuards(SalesManagerGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an RFP record' })
  @ApiResponse({ status: 201, type: Rfp })
  create(@Body() dto: CreateRfpDto, @Headers('x-user-id') actorId?: string) {
    return this.rfpsService.create(dto, undefined, actorId);
  }

  @Get()
  @ApiOperation({ summary: 'List RFPs with pagination and filters' })
  @ApiResponse({ status: 200, type: PaginatedRfpsResponseDto })
  findAll(@Query() query: ListRfpsQueryDto) {
    return this.rfpsService.findAll(query);
  }

  @Post('lead/:leadId/attach-opportunity')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Link all RFPs for a lead to the same persisted opportunity (service-to-service)' })
  attachOpportunityToLeadRfps(
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() body: AttachLeadOpportunityDto,
  ) {
    return this.leadOppBridge.attachOpportunityToLeadRfps(leadId, body.opportunityId).then((updated) => ({
      leadId,
      opportunityId: body.opportunityId.trim().toUpperCase(),
      rfpsUpdated: updated,
    }));
  }

  @Get('lead/:leadId')
  @ApiOperation({ summary: 'List RFPs linked to a lead' })
  @ApiParam({ name: 'leadId', format: 'uuid' })
  @ApiResponse({ status: 200, type: [Rfp] })
  findByLead(@Param('leadId', ParseUUIDPipe) leadId: string) {
    return this.rfpsService.findByLeadId(leadId);
  }

  @Get('opportunity/:opportunityId')
  @ApiOperation({ summary: 'List RFPs linked to an opportunity' })
  @ApiParam({ name: 'opportunityId', description: 'Opportunity public id (OPP-YYYY-NNNNN)' })
  @ApiResponse({ status: 200, type: [Rfp] })
  findByOpportunity(
    @Param('opportunityId') opportunityId: string,
  ) {
    return this.rfpsService.findByOpportunityId(opportunityId);
  }

  @Get(':rfpId')
  @ApiOperation({ summary: 'Get RFP by id' })
  @ApiParam({ name: 'rfpId', format: 'uuid' })
  @ApiResponse({ status: 200, type: Rfp })
  @ApiNotFoundResponse({ description: 'RFP not found' })
  findOne(@Param('rfpId', ParseUUIDPipe) rfpId: string) {
    return this.rfpsService.findOne(rfpId);
  }

  @Patch(':rfpId')
  @UseGuards(SalesManagerGuard)
  @ApiOperation({ summary: 'Update RFP fields' })
  @ApiParam({ name: 'rfpId', format: 'uuid' })
  @ApiResponse({ status: 200, type: Rfp })
  @ApiNotFoundResponse({ description: 'RFP not found' })
  update(
    @Param('rfpId', ParseUUIDPipe) rfpId: string,
    @Body() dto: UpdateRfpDto,
    @Headers('x-user-id') actorId?: string,
  ) {
    return this.rfpsService.update(rfpId, dto, undefined, actorId);
  }

  @Delete(':rfpId')
  @ApiOperation({ summary: 'Disabled: RFPs are never deleted' })
  @ApiParam({ name: 'rfpId', format: 'uuid' })
  @ApiResponse({ status: 405, description: 'RFPs cannot be deleted' })
  remove(): never {
    throw new MethodNotAllowedException('RFPs cannot be deleted');
  }
}