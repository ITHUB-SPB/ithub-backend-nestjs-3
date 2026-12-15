import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_PIPE } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { envSchema, type Env } from './config.js';
import { NotesModule } from "./notes/notes.module.js";
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema, envFilePath: '.env.local' }),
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
        NotesModule,
        UsersModule,
        AuthModule
    ],
    providers: [{ provide: APP_PIPE, useClass: StandardSchemaValidationPipe }]
})
export class AppModule { }