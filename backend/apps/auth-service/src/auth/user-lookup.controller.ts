import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { LocalIdentityService } from '../users/local-identity.service';

export interface UserLookupResponse {
  id: string;
  name: string;
  active: boolean;
  roles: string[];
}

/**
 * Service-to-service user lookup (Assignment Service checks that a user exists and
 * has the right role). Not routed by the API gateway; returns no email or credentials.
 */
@Controller('api/v1/users')
export class UserLookupController {
  constructor(private readonly identity: LocalIdentityService) {}

  @Get(':id')
  findOne(@Param('id') id: string): UserLookupResponse {
    const user = this.identity.listUsers().find((u) => u.userId === id);
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return { id: user.userId, name: user.name, active: true, roles: user.roles };
  }
}
