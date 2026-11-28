import { Controller, Post, Body, HttpCode, HttpStatus, Res } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto);
    
    // Stockage du JWT dans un Cookie HttpOnly (Sécurité RG05 & section 7.4)
    res.cookie('access_token', result.access_token, {
      httpOnly: true, // Inaccessible via JavaScript (protection XSS)
      secure: process.env.NODE_ENV === 'production', // Uniquement en HTTPS en production
      sameSite: 'strict', // Protection CSRF
      maxAge: 1000 * 60 * 60 * 24, // Expire dans 24 heures
    });

    return {
      message: result.message,
      user: result.user
    };
  }
}