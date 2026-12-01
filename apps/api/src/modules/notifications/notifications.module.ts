import { Global, Module } from '@nestjs/common';
import { ChannelDeliveryAdapter } from './adapters/channel-delivery.adapter';
import { NotificationsController } from './notifications.controller';
import { NotificationsProcessor } from './notifications.processor';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsProcessor, ChannelDeliveryAdapter],
  exports: [NotificationsService],
})
export class NotificationsModule {}
