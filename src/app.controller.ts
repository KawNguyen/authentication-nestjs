import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Can } from '@nestjs/authorization';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Can.Anyone()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
