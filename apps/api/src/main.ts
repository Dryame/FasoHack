import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Préfixe global pour l'API (ex: /api/v1/auth)
  app.setGlobalPrefix('api/v1');

  // Activer CORS pour permettre au frontend (Next.js) de communiquer avec l'API
  app.enableCors({
    origin: 'http://localhost:3000', 
    credentials: true, 
  });

  // Validation automatique des données entrantes
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`🚀 API FasoHack démarrée sur : http://localhost:${port}/api/v1`);
}
bootstrap();