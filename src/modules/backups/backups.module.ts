import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import { AdminBackupsController } from './admin-backups.controller.js';
import { BackupsService } from './backups.service.js';

@Module({
  imports: [SettingsModule],
  controllers: [AdminBackupsController],
  providers: [BackupsService],
})
export class BackupsModule {}
