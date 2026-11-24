import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClinicJoinService } from './clinic-join.service.js';
import { ClinicPermission } from './clinic-panel.constants.js';
import { ClinicPanel, CurrentClinic } from './clinic-panel.guard.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import { InviteVetByPhoneDto, QueryJoinRequestsDto } from './dto/join.dto.js';

@ApiTags('Clinic Team')
@ClinicPanel(ClinicPermission.MEMBERS_MANAGE)
@Controller('clinic/invite-code')
export class ClinicInviteCodeController {
  constructor(private readonly joinService: ClinicJoinService) {}

  @Get()
  @ApiOperation({ summary: 'The code vets enter to ask to join the team' })
  get(@CurrentClinic() ctx: ClinicContext) {
    return this.joinService.getInviteCode(ctx.clinicId);
  }

  @Post('regenerate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Replace the invite code with a new one' })
  regenerate(@CurrentClinic() ctx: ClinicContext) {
    return this.joinService.regenerateInviteCode(ctx.clinicId);
  }
}

@ApiTags('Clinic Team')
@ClinicPanel(ClinicPermission.MEMBERS_MANAGE)
@Controller('clinic/join-requests')
export class ClinicJoinRequestsController {
  constructor(private readonly joinService: ClinicJoinService) {}

  @Get()
  @ApiOperation({ summary: 'Vet join requests and sent invitations' })
  list(
    @CurrentClinic() ctx: ClinicContext,
    @Query() query: QueryJoinRequestsDto,
  ) {
    return this.joinService.listForClinic(ctx, query);
  }

  @Post('invite')
  @ApiOperation({
    summary: 'Invite a registered vet by phone; the vet accepts in the vet app',
  })
  invite(
    @CurrentClinic() ctx: ClinicContext,
    @Body() dto: InviteVetByPhoneDto,
  ) {
    return this.joinService.inviteVet(ctx, dto.phoneNumber, dto.message);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a vet request: the vet becomes a member' })
  approve(
    @CurrentClinic() ctx: ClinicContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.joinService.approve(ctx, id);
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.OK)
  decline(
    @CurrentClinic() ctx: ClinicContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.joinService.decline(ctx, id);
  }
}
