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
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ClinicJoinService } from '../clinic-panel/clinic-join.service.js';
import { JoinByCodeDto } from '../clinic-panel/dto/join.dto.js';
import { RegisterVetDto } from './dto/vet-registration.dto.js';
import { CurrentVet, VetPanel } from './vet-panel.guard.js';
import type { VetContext } from './vet-panel.guard.js';
import { VetRegistrationService } from './vet-registration.service.js';

@ApiTags('Vet Teams')
@VetPanel()
@Controller('vet/teams')
export class VetTeamsController {
  constructor(private readonly joinService: ClinicJoinService) {}

  @Get()
  @ApiOperation({
    summary:
      "Clinics the vet belongs to, pending clinic invitations and the vet's own join requests",
  })
  list(@CurrentVet() ctx: VetContext) {
    return this.joinService.teamsFor(ctx.vetId);
  }

  @Post('join')
  @ApiOperation({
    summary:
      'Ask to join a clinic with its invite code; the clinic manager reviews it',
  })
  join(@CurrentVet() ctx: VetContext, @Body() dto: JoinByCodeDto) {
    return this.joinService.requestByCode(ctx.vetId, dto.code, dto.message);
  }

  @Post('invitations/:id/accept')
  @HttpCode(HttpStatus.OK)
  accept(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.joinService.acceptInvitation(ctx.vetId, id);
  }

  @Post('invitations/:id/decline')
  @HttpCode(HttpStatus.OK)
  decline(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.joinService.declineInvitation(ctx.vetId, id);
  }

  @Post('requests/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Withdraw a pending join request' })
  cancel(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.joinService.cancelRequest(ctx.vetId, id);
  }

  @Delete(':clinicId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Leave a clinic' })
  @ApiNoContentResponse()
  leave(
    @CurrentVet() ctx: VetContext,
    @Param('clinicId', ParseUUIDPipe) clinicId: string,
  ) {
    return this.joinService.leave(ctx.vetId, clinicId);
  }
}

@ApiTags('Vet Registration')
@Controller('vet/register')
export class VetRegistrationController {
  constructor(private readonly registrationService: VetRegistrationService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Register an independent vet (first verify the phone via auth/register/send-otp and verify-otp)',
  })
  register(@Body() dto: RegisterVetDto) {
    return this.registrationService.register(dto);
  }
}
