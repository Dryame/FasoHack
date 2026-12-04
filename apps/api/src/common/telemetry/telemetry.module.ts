import { Global, Module } from '@nestjs/common';
import { PlatformTelemetryService } from './platform-telemetry.service';

@Global()
@Module({
  providers: [PlatformTelemetryService],
  exports: [PlatformTelemetryService],
})
export class TelemetryModule {}
