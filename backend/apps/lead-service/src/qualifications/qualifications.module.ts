import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Lead } from '../entities/lead.entity';
import { LeadQualification } from '../entities/lead-qualification.entity';
import { HistoryModule } from '../history/history.module';
import { LeadsModule } from '../leads/leads.module';
import { QualificationsController } from './qualifications.controller';
import { QualificationsService } from './qualifications.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([LeadQualification, Lead]),
    HistoryModule,
    LeadsModule,
  ],
  controllers: [QualificationsController],
  providers: [QualificationsService],
})
export class QualificationsModule {}