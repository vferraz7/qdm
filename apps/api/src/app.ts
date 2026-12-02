import 'reflect-metadata';
import type { INestApplication, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import type { Config } from './config/config.js';

/** Monta a API sem escutar porta: usado pelo `main.ts` e pelos testes. */
export async function criarApp(
  config: Config,
  modulosExtras: Type[] = [],
): Promise<INestApplication> {
  // As opções do Nest são tipadas como classe, mas a API pública espera um objeto literal.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  const app = await NestFactory.create(AppModule.com(config, modulosExtras), {
    logger: config.NODE_ENV === 'test' ? false : ['log', 'warn', 'error'],
  });
  app.enableShutdownHooks();

  const documento = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('API QDM')
      .setDescription('Plataforma da Quintais da Mata.')
      .setVersion('0.0.0')
      .build(),
  );
  SwaggerModule.setup('docs', app, documento, { jsonDocumentUrl: 'docs-json' });

  return app;
}
