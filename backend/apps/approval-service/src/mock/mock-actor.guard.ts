import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { IdentityRequest } from '../../../../libs/common/src/auth/require-internal-identity';
import { forbiddenError } from '../shared/errors';
import { ACTOR_DIRECTORY, ActorDirectory } from './actor-directory';
import { ActorContextRequest } from './actor.types';
import { MockTokenCodec } from './mock-token.codec';

@Injectable()
export class MockActorGuard implements CanActivate {
  constructor(
    private readonly tokens: MockTokenCodec,
    @Inject(ACTOR_DIRECTORY) private readonly directory: ActorDirectory,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ActorContextRequest & IdentityRequest>();
    const actor = this.directory.findActor(this.signedInActor(request) ?? this.actorId(request.headers));
    if (actor === undefined) {
      throw forbiddenError('Unknown actor');
    }
    request.actor = actor;
    return true;
  }

  /**
   * Calls signed by the gateway: the signed-in user's own approval actor, in every environment.
   * A user without one is refused here, never passed on to the header or token checks below.
   */
  private signedInActor(request: IdentityRequest): string | undefined {
    const identity = request.dealpulseIdentity;
    if (identity?.kind !== 'user') return undefined;
    if (!identity.actor) throw forbiddenError('You do not have an approval role');
    return identity.actor;
  }

  /** Calls from other services: `x-actor-id` in development, otherwise a signed mock token. */
  private actorId(headers: Record<string, string | string[] | undefined>): string {
    const devActor = this.header(headers, 'x-actor-id');
    if (process.env.NODE_ENV !== 'production' && devActor !== undefined && devActor.length > 0) {
      return devActor;
    }
    return this.tokens.verify(this.extractToken(headers)).actorId;
  }

  private extractToken(headers: Record<string, string | string[] | undefined>): string {
    const authorization = this.header(headers, 'authorization');
    if (authorization?.startsWith('Bearer ') === true) {
      return authorization.slice(7).trim();
    }
    const token = this.header(headers, 'x-mock-token');
    if (token !== undefined && token.length > 0) {
      return token;
    }
    throw forbiddenError('Mock token required');
  }

  private header(
    headers: Record<string, string | string[] | undefined>,
    name: string,
  ): string | undefined {
    const value = headers[name];
    return Array.isArray(value) ? value[0] : value;
  }
}
