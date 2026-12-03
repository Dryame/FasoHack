import { Global, Module } from '@nestjs/common';
import { ClamAvService } from './clamav.service';
import { StepUpAuthService } from './step-up-auth.service';

@Global()
@Module({
  providers: [ClamAvService, StepUpAuthService],
  exports: [ClamAvService, StepUpAuthService],
})
export class SecurityModule {}
