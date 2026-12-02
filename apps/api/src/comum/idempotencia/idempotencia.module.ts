import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { IdempotenciaInterceptor } from './idempotencia.interceptor.js';

/** Liga o interceptor em todas as rotas; ele só age em escritas com `Idempotency-Key`. */
@Module({ providers: [{ provide: APP_INTERCEPTOR, useClass: IdempotenciaInterceptor }] })
export class IdempotenciaModule {}
