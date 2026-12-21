import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ActorId } from '../common/actor';
import { ok } from '../common/api-response';
import { OpportunityRole } from '../common/opportunity-role.guard';
import { DeclineReevaluationDto, RequestReevaluationDto } from './dto/reevaluation.dto';
import { OpportunityReevaluationService } from './opportunity-reevaluation.service';

/** Approving a request is `POST /opportunities/:id/reopen`, which picks the stage the deal returns to. */
@Controller('opportunities/:id/reevaluation')
export class OpportunityReevaluationController {
  constructor(private readonly reevaluation: OpportunityReevaluationService) {}

  @Post('request')
  @OpportunityRole('request-reevaluation')
  @HttpCode(HttpStatus.OK)
  async request(@Param('id') id: string, @Body() dto: RequestReevaluationDto, @ActorId() actor?: number) {
    return ok(await this.reevaluation.request(id, dto.reason, actor));
  }

  @Post('decline')
  @OpportunityRole('reopen')
  @HttpCode(HttpStatus.OK)
  async decline(@Param('id') id: string, @Body() dto: DeclineReevaluationDto, @ActorId() actor?: number) {
    return ok(await this.reevaluation.decline(id, dto.comment, actor));
  }
}
