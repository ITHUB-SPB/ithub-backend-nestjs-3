import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { EventEmitterModule } from '@nestjs/event-emitter';
import { LocksModule } from '@nestjs/locks';
import { APP_PIPE, APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { ThrottlerGuard, ThrottlerModule, minutes, normalizeIp } from '@nestjs/throttler';

import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';

import { envSchema, type Env } from './config.js';
import { NotesModule } from "./notes/notes.module.js";
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { accountEmail } from './auth/account-email.js';
import { HealthModule } from './health/health.module.js';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema, envFilePath: '.env.local' }),
        EventEmitterModule.forRoot(),
        // Like the event emitter, these locks are local to one API process.
        LocksModule.forRoot({ allowInMemoryStorage: true }),
        DrizzleModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService<Env, true>) => ({
                drizzle,
                connection: config.get('DATABASE_URL', { infer: true }),
            }),
        }),
        AuthenticationModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService<Env, true>) => ({
                accessToken: {
                    key: config.get('JWT_SECRET', { infer: true }),
                    issuer: 'notes-api',
                    audience: 'notes-api',
                    ttl: '15m',
                },
                refreshToken: { ttl: '30d', absoluteTtl: '90d' },
            }),
        }),
        ThrottlerModule.forRoot([
            // Per IP address, on every route.
            { name: 'default', ttl: minutes(1), limit: 100 },
            // Per email and IP address, wherever the request body names an account.
            {
                name: 'account',
                ttl: minutes(15),
                limit: 5,
                skipIf: (context) => !accountEmail(context.switchToHttp().getRequest()),
                getTracker: (req) => `${accountEmail(req)}|${normalizeIp(req.ip)}`,
            },
        ]),
        NotesModule,
        UsersModule,
        AuthModule,
        HealthModule
    ],
    providers: [
        { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
    ]
})
export class AppModule { }
