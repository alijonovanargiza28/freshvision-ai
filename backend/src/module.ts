import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { Db, AccessGuard, AuthService } from './security';
import { AuthController, HealthController, UsersController, InspectionsController, BatchesController, AnalyticsController, CatalogController, AlertsController, ModelsController, ReportsController, AuditController } from './routes';
@Module({ imports:[JwtModule.register({secret:process.env.JWT_SECRET})], controllers:[AuthController,HealthController,UsersController,InspectionsController,BatchesController,AnalyticsController,CatalogController,AlertsController,ModelsController,ReportsController,AuditController], providers:[Db,AccessGuard,AuthService] })
export class AppModule {}
