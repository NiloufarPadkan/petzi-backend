import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/auth.guards.js';
import { PaymentGatewayService } from './gateways/payment-gateway.service.js';

@ApiTags('Payments')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('payments/gateways')
export class PaymentGatewaysController {
  constructor(private readonly gateways: PaymentGatewayService) {}

  @Get()
  @ApiOperation({
    summary:
      'Active gateways the payer can choose from (code and name). Pass the code as `gateway` to a checkout.',
  })
  list() {
    return this.gateways.listActive();
  }
}
