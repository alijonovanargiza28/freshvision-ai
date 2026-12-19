import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './module';
async function bootstrap() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  // Single-process development limit; use a shared store and trusted proxy policy in production.
  const attempts = new Map<string, {count:number; until:number}>();
  app.use((req:any,res:any,next:any)=>{
    if(req.path !== '/api/auth/login') return next();
    const key=req.ip || req.socket.remoteAddress || 'unknown'; const now=Date.now();
    let entry=attempts.get(key); if(!entry || entry.until<now) entry={count:0,until:now+60000};
    entry.count++; attempts.set(key,entry);
    if(attempts.size>10000) for(const [k,v] of attempts) if(v.until<now) attempts.delete(k);
    if(entry.count>10) return res.status(429).json({message:'Too many login attempts'});
    next();
  });
  app.enableCors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:3100', credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.setGlobalPrefix('api');
  const config = new DocumentBuilder().setTitle('FreshVision API').setVersion('0.1').addBearerAuth().build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT || 4100), process.env.HOST || '127.0.0.1');
}
bootstrap();
