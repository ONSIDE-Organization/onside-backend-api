import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { validateEnv } from './config/validation.schema';
import configuration from './config/configuration';

import { PrismaModule } from './infra/prisma/prisma.module';
import { FirebaseModule } from './infra/firebase/firebase.module';

import { AuthModule } from './modules/auth/auth.module';
import { AdminModule } from './modules/admin/admin.module';
import { UsersModule } from './modules/users/users.module';
import { HealthModule } from './modules/health/health.module';

import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { PrismaErrorFilter } from './common/filters/prisma-error.filter';
import { TransformResponseInterceptor } from './common/interceptors/transform-response.interceptor';
import { RequestLoggerInterceptor } from './common/interceptors/request-logger.interceptor';
import { ScoringModule } from './modules/scoring/scoring.module';
import { PredictionsModule } from './modules/predictions/predictions.module';
import { SportsApiModule } from './infra/sports-api/sports-api.module';
import { JobsModule } from './jobs/jobs.module';
import { RivalriesModule } from './modules/rivalries/rivalries.module';
import { LeaguesModule } from './modules/leagues/leagues.module';
import { MatchweeksModule } from './modules/matchweeks/matchweeks.module';
import { CatalogModule } from './modules/catalog/catalog.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
      load: [configuration],
    }),

    PrismaModule,
    FirebaseModule,
    SportsApiModule,
    PredictionsModule,
    ScoringModule,
    JobsModule,
    MatchweeksModule,
    CatalogModule,
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('jwt.secret'),
        signOptions: {
          expiresIn: config.getOrThrow<string | number>('jwt.expiresIn') as any,
        },
      }),
    }),

    PassportModule.register({ defaultStrategy: 'jwt' }),

    HealthModule,
    AuthModule,
    AdminModule,
    UsersModule,
    RivalriesModule,
    LeaguesModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_INTERCEPTOR, useClass: TransformResponseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggerInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_FILTER, useClass: PrismaErrorFilter },
  ],
})
export class AppModule {}
