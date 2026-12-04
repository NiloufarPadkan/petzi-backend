import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../modules/auth/guards/auth.guards.js';
import { RolesGuard } from '../guards/roles.guard.js';
import { Roles } from './roles.decorator.js';
import { UserRole } from '../enums/user-role.enum.js';

/** JWT + admin role guard, with the Swagger bearer marker. */
export const AdminOnly = () =>
  applyDecorators(
    ApiBearerAuth('JWT'),
    UseGuards(JwtAuthGuard, RolesGuard),
    Roles(UserRole.ADMIN),
  );
