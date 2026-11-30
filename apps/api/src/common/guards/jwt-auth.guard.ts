import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';

// 1. On étend l'interface Request d'Express pour déclarer la propriété "user"
export interface RequestWithUser extends Request {
  user: { sub: string; email: string; role: string };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    // 2. On utilise notre interface étendue ici
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = request.cookies?.access_token;

    if (!token) {
      throw new UnauthorizedException('Accès refusé. Veuillez vous connecter.');
    }

    try {
      const payload = this.jwtService.verify(token);
      
      // 3. TypeScript sait maintenant que request.user existe
      request.user = payload; 
      return true;
    } catch {
      throw new UnauthorizedException('Session expirée ou invalide.');
    }
  }
}
