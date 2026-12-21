import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from './users.interface.js';
import { Can } from '@nestjs/authorization';

@Controller('me')
@Can.Anyone()
@Controller('me')
export class MeController {
    @Get()
    me(@CurrentUser() user: User) {
        return user;
    }
}
