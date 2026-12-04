import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/user-role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/auth.guards';
import { AdminUserActivitiesService } from './admin-user-activities.service';
import { UserActivityListResponseDto } from './dto/user-activity.dto';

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
      'List recent pet-owner activity (in-memory mock until an activity ledger exists)',
  })
  @ApiOkResponse({ type: UserActivityListResponseDto })
  findAll(@Param('id', ParseUUIDPipe) id: string) {
    return this.activitiesService.findAll(id);
  }
}
