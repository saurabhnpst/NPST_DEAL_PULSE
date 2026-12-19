import { OpportunityRole } from '../common/opportunity-role.guard';
import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ok } from '../common/api-response';
import { ActorId } from '../common/actor';
import { OpportunityContributorsService } from './opportunity-contributors.service';
import { TagPresalesDto, UpdateContributorsDto } from './dto/update-contributors.dto';

@Controller('opportunities/:id/contributors')
export class OpportunityContributorsController {
  constructor(private readonly contributors: OpportunityContributorsService) {}

  @Get()
  async get(@Param('id') id: string) {
    return ok(await this.contributors.get(id));
  }

  @Patch()
  @OpportunityRole('edit')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateContributorsDto,
    @ActorId() actor?: number,
  ) {
    return ok(await this.contributors.update(id, dto, actor));
  }

  /** Sales chooses the Pre-Sales person on an RFP deal, also while Pre-Sales edits the rest of it. */
  @Patch('presales-owner')
  @OpportunityRole('tag-presales')
  async tagPresales(@Param('id') id: string, @Body() dto: TagPresalesDto, @ActorId() actor?: number) {
    return ok(await this.contributors.tagPresales(id, dto.presalesUserId, actor));
  }
}
