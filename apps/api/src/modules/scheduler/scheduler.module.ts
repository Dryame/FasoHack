import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ProjectsModule } from '../projects/projects.module';
import { HackathonSchedulerService } from './hackathon-scheduler.service';

@Module({
  imports: [ScheduleModule.forRoot(), ProjectsModule],
  providers: [HackathonSchedulerService],
})
export class SchedulerModule {}
