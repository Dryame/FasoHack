import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');

  // Configuration globale de l'API
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());

  // Activation de CORS pour le frontend (à externaliser dans la configuration plus tard)
  app.enableCors({
    origin: 'http://localhost:3000',
    credentials: true,
  });

  // Validation stricte des données entrantes (basée sur les DTOs)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = process.env.PORT || 3001;
  await app.listen(port);

  logger.log(`API FasoHack démarrée sur le port ${port}`);
}
bootstrap();
