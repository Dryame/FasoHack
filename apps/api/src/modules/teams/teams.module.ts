import { Module } from '@nestjs/common';
import { InvitationsService } from './invitations.service';
import { TeamsController } from './teams.controller';
import { TeamsService } from './teams.service';

@Module({
  controllers: [TeamsController],
  providers: [TeamsService, InvitationsService],
  exports: [TeamsService],
})
export class TeamsModule {}
