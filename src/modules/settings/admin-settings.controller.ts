import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Post,
  Put,
  Req,
  ServiceUnavailableException,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { AdminOnly } from '../../common/decorators/admin-only.decorator.js';
import { SettingsGroup } from '../../common/enums/admin-panel.enums.js';
import { IsIranianPhone } from '../../common/validators/is-iranian-phone.validator.js';
import type { AuthenticatedRequest } from '../auth/interfaces/auth.interface.js';
import { SettingsService } from './settings.service.js';

class TestSmsDto {
  @IsIranianPhone()
  phoneNumber: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  message?: string;
}

class CreateBackupDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  includes?: string[];
}

class RestoreBackupDto {
  @IsUUID()
  backupId: string;
}

@ApiTags('Admin Settings')
@AdminOnly()
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'All settings groups (secrets masked)' })
  @ApiOkResponse()
  getAll() {
    return this.settingsService.getAll();
  }

  @Post('email-sms/test-sms')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Send a test SMS through the configured provider' })
  async testSms(@Body() dto: TestSmsDto) {
    await this.settingsService.sendTestSms(dto.phoneNumber, dto.message);
  }

  @Post('email-sms/test-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Send a test email (no mail transport yet)' })
  testEmail() {
    throw new ServiceUnavailableException(
      'سرویس ایمیل هنوز پیاده‌سازی نشده است',
    );
  }

  @Get('backup/history')
  @ApiOperation({ summary: 'Mock backup archive list' })
  @ApiOkResponse()
  listBackups() {
    return this.settingsService.listBackups();
  }

  @Post('backup/manual')
  @ApiOperation({ summary: 'Create a mock manual backup entry' })
  @ApiOkResponse()
  createBackup(@Body() dto: CreateBackupDto) {
    return this.settingsService.createBackup(dto);
  }

  @Post('backup/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mock restore from a backup entry' })
  restoreBackup(@Body() dto: RestoreBackupDto) {
    this.settingsService.restoreBackup(dto.backupId);
  }

  @Get('backup/:id/download')
  @ApiOperation({ summary: 'Download a mock backup payload' })
  @Header('Content-Type', 'application/json')
  downloadBackup(@Param('id') id: string) {
    const file = this.settingsService.getBackupDownload(id);
    return new StreamableFile(file.content, {
      type: 'application/json',
      disposition: `attachment; filename="${file.filename}"`,
    });
  }

  @Post('other/regenerate-api-key')
  @ApiOperation({ summary: 'Rotate the mock public API key' })
  @ApiOkResponse()
  regenerateApiKey(@Req() req: AuthenticatedRequest) {
    return this.settingsService.regeneratePublicApiKey(req.user.sub);
  }

  @Get(':group')
  @ApiParam({ name: 'group', enum: SettingsGroup })
  @ApiOkResponse()
  getGroup(
    @Param('group', new ParseEnumPipe(SettingsGroup)) group: SettingsGroup,
  ) {
    return this.settingsService.getGroup(group);
  }

  @Put(':group')
  @ApiOperation({
    summary: 'Update some keys of a group; unknown keys are rejected',
  })
  @ApiParam({ name: 'group', enum: SettingsGroup })
  @ApiOkResponse()
  update(
    @Param('group', new ParseEnumPipe(SettingsGroup)) group: SettingsGroup,
    @Body() body: Record<string, unknown>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.settingsService.updateGroup(group, body, req.user.sub);
  }
}
