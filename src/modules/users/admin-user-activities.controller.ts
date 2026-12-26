import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { JwtAuthGuard } from '../auth/guards/auth.guards.js';
import { AdminUserActivitiesService } from './admin-user-activities.service.js';
import { UserActivityListResponseDto } from './dto/user-activity.dto.js';

@ApiTags('Admin Users')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiParam({ name: 'id', description: 'User UUID' })
@Controller('admin/users/:id/activities')
export class AdminUserActivitiesController {
  constructor(private readonly activitiesService: AdminUserActivitiesService) {}

  @Get()
  @ApiOperation({
    summary:
      'Latest reservations, payments, messages, tickets and pets of an owner',
  })
  @ApiOkResponse({ type: UserActivityListResponseDto })
  findAll(@Param('id', ParseUUIDPipe) id: string) {
    return this.activitiesService.findAll(id);
  }
}
