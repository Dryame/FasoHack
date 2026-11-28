import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

// Vérification stricte au démarrage
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('ERREUR FATALE DE SÉCURITÉ : La variable JWT_SECRET est introuvable dans le fichier .env');
}

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: jwtSecret,
      signOptions: { expiresIn: '1d' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}