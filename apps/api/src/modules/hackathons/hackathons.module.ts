import { Module } from '@nestjs/common';
import { HackathonLifecycleService } from './hackathon-lifecycle.service';
import { HackathonStaffService } from './hackathon-staff.service';
import { HackathonsController } from './hackathons.controller';
import { HackathonsService } from './hackathons.service';

@Module({
  controllers: [HackathonsController],
  providers: [HackathonsService, HackathonLifecycleService, HackathonStaffService],
  exports: [HackathonsService],
})
export class HackathonsModule {}
