import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { UserStatus } from '@prisma/client';
import type { Server, Socket } from 'socket.io';
import type { AuthenticatedUser } from '../../common/guards/jwt-auth.guard';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuthorizationService } from '../authorization/authorization.service';

interface SocketDataWithAuth {
  user?: AuthenticatedUser;
}

function parseCookies(rawHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!rawHeader) {
    return result;
  }
  for (const part of rawHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const name = part.slice(0, eqIndex).trim();
    const value = decodeURIComponent(part.slice(eqIndex + 1).trim());
    result[name] = value;
  }
  return result;
}

@WebSocketGateway({
  namespace: '/realtime',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server?: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly publicKey: string;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly authz: AuthorizationService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.publicKey = configService.get('JWT_PUBLIC_KEY', { infer: true });
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const cookies = parseCookies(client.handshake.headers.cookie);
      const token = cookies['access_token'];
      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = this.jwtService.verify<AuthenticatedUser>(token, {
        algorithms: ['ES256'],
        publicKey: this.publicKey,
      });
      if (payload.purpose !== 'ACCESS') {
        client.disconnect(true);
        return;
      }

      const [user, session] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: { status: true, deletedAt: true },
        }),
        this.prisma.session.findUnique({
          where: { id: payload.sid },
          select: { revokedAt: true, expiresAt: true },
        }),
      ]);

      if (
        !user ||
        user.status !== UserStatus.ACTIVE ||
        user.deletedAt !== null ||
        !session ||
        session.revokedAt !== null ||
        session.expiresAt <= new Date()
      ) {
        client.disconnect(true);
        return;
      }

      (client.data as SocketDataWithAuth).user = payload;
      await client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const user = (client.data as SocketDataWithAuth).user;
    if (user) {
      this.logger.debug(`Socket déconnecté pour ${user.sub}`);
    }
  }

  // RG05 : Rejoindre une salle hackathon uniquement après vérification des droits côté serveur
  @SubscribeMessage('hackathon:join')
  async handleJoinHackathon(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { hackathonId?: string },
  ): Promise<{ joinedRooms: string[] }> {
    const user = (client.data as SocketDataWithAuth).user;
    const hackathonId = payload?.hackathonId;
    if (!user || !hackathonId) {
      throw new WsException('Authentification et hackathonId requis.');
    }

    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
      select: { id: true, organizationId: true },
    });
    if (!hackathon) {
      throw new WsException('Hackathon introuvable.');
    }

    const [hackPerms, orgPerms, participationMember] = await Promise.all([
      this.authz.getHackathonPermissions(user.sub, hackathonId),
      this.authz.getOrganizationPermissions(user.sub, hackathon.organizationId),
      this.prisma.participationMember.findFirst({
        where: { hackathonId, userId: user.sub, leftAt: null },
        include: { participation: { select: { id: true, status: true } } },
      }),
    ]);

    const joinedRooms: string[] = [];
    const isOrganizerOrStaff =
      hackPerms.size > 0 || orgPerms.has('organisation.members.manage');

    if (isOrganizerOrStaff) {
      const staffRoom = `hackathon:${hackathonId}:staff`;
      await client.join(staffRoom);
      joinedRooms.push(staffRoom);
    }

    if (hackPerms.has('hackathon.monitor') || orgPerms.has('organisation.members.manage')) {
      const orgRoom = `hackathon:${hackathonId}:organizers`;
      await client.join(orgRoom);
      joinedRooms.push(orgRoom);
    }

    if (participationMember) {
      const participantsRoom = `hackathon:${hackathonId}:participants`;
      const targetRoom = `hackathon:${hackathonId}:status:${participationMember.participation.status}`;
      const partRoom = `participation:${participationMember.participationId}`;
      await Promise.all([
        client.join(participantsRoom),
        client.join(targetRoom),
        client.join(partRoom),
      ]);
      joinedRooms.push(participantsRoom, targetRoom, partRoom);
    }

    if (joinedRooms.length === 0) {
      throw new WsException('Accès temps réel refusé pour ce hackathon.');
    }

    return { joinedRooms };
  }

  emitToRoom(room: string, event: string, data: unknown): void {
    this.server?.to(room).emit(event, data);
  }
}
