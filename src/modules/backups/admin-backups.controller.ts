import { createReadStream } from 'node:fs';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { AdminOnly } from '../../common/decorators/admin-only.decorator.js';
import { BACKUP_PARTS, type BackupPart } from './backup-store.js';
import { BackupsService } from './backups.service.js';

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
  @ArrayMinSize(1, {
    message: 'حداقل یک مورد را برای پشتیبان‌گیری انتخاب کنید',
  })
  @IsIn(BACKUP_PARTS, { each: true })
  includes?: BackupPart[];
}

class RestoreBackupDto {
  @IsUUID()
  backupId: string;
}

@ApiTags('Admin Settings')
@AdminOnly()
@Controller('admin/settings/backup')
export class AdminBackupsController {
  constructor(private readonly backupsService: BackupsService) {}

  @Get('history')
  @ApiOperation({ summary: 'Backups on the server, newest first' })
  @ApiOkResponse()
  list() {
    return this.backupsService.list();
  }

  @Post('manual')
  @ApiOperation({ summary: 'Back up the database, uploads and/or settings' })
  @ApiOkResponse()
  create(@Body() dto: CreateBackupDto) {
    return this.backupsService.create(dto);
  }

  @Post('restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Replace the current data with a backup (saves it first)',
  })
  async restore(@Body() dto: RestoreBackupDto) {
    await this.backupsService.restore(dto.backupId);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download a backup file (gzipped JSON lines)' })
  async download(@Param('id', ParseUUIDPipe) id: string) {
    const file = await this.backupsService.getDownload(id);
    return new StreamableFile(createReadStream(file.path), {
      type: 'application/gzip',
      disposition: `attachment; filename="${file.filename}"`,
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a backup' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.backupsService.remove(id);
  }
}
