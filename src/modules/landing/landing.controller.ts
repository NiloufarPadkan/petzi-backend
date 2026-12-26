import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { LandingService } from './landing.service.js';

@ApiTags('Landing')
@Controller('landing')
export class LandingController {
  constructor(private readonly landing: LandingService) {}

  @Get('stats')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public counters for the Landing page trust strip' })
  stats() {
    return this.landing.stats();
  }
}
