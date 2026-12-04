import { Request } from 'express';
import { UserRole } from '../../../common/enums/user-role.enum.js';

export interface JwtPayload {
  sub: string;
  phoneNumber?: string;
  role: UserRole;
  type: 'access';
  tokenVersion: number;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}
