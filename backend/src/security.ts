import { CanActivate, createParamDecorator, ExecutionContext, Injectable, SetMetadata, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient, Role } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class Db extends PrismaClient { async onModuleDestroy() { await this.$disconnect(); } }
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
export const Actor = createParamDecorator((_d: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user);
export const digest = (token: string) => createHash('sha256').update(token).digest('hex');
@Injectable()
export class AuthService {
 constructor(private db: Db, private jwt: JwtService) {}
 async issue(user: {id:string; role:Role; tokenVersion:number}) {
   const accessToken = await this.jwt.signAsync({sub:user.id, role:user.role, ver:user.tokenVersion}, {expiresIn:'15m'});
   const refreshToken = randomBytes(48).toString('base64url');
   await this.db.refreshToken.create({data:{userId:user.id, tokenHash:digest(refreshToken), expiresAt:new Date(Date.now()+7*86400000)}});
   return {accessToken, refreshToken};
 }
 async login(email:string,password:string) {
   const user=await this.db.user.findUnique({where:{email:email.trim().toLowerCase()}});
   if (!user || user.status!=='ACTIVE' || !(await bcrypt.compare(password,user.passwordHash))) throw new UnauthorizedException('Invalid credentials');
   return {...await this.issue(user), user:{id:user.id,name:user.name,email:user.email,role:user.role}};
 }
 async refresh(token:string) {
   const hash=digest(token); const session=await this.db.refreshToken.findUnique({where:{tokenHash:hash},include:{user:true}});
   if (!session || session.revokedAt || session.expiresAt < new Date() || session.user.status!=='ACTIVE') throw new UnauthorizedException('Invalid session');
   const revoked=await this.db.refreshToken.updateMany({where:{id:session.id, revokedAt:null},data:{revokedAt:new Date()}});
   if (revoked.count!==1) throw new UnauthorizedException('Invalid session');
   return this.issue(session.user);
 }
 async logout(token:string) { await this.db.refreshToken.updateMany({where:{tokenHash:digest(token),revokedAt:null},data:{revokedAt:new Date()}}); }
}
@Injectable()
export class AccessGuard implements CanActivate {
 constructor(private jwt:JwtService, private db:Db, private reflector:Reflector) {}
 async canActivate(ctx:ExecutionContext) {
   const request=ctx.switchToHttp().getRequest(); const raw=request.headers.authorization;
   if (!raw?.startsWith('Bearer ')) throw new UnauthorizedException();
   let payload:any; try { payload=await this.jwt.verifyAsync(raw.slice(7)); } catch { throw new UnauthorizedException(); }
   const user=await this.db.user.findUnique({where:{id:payload.sub},select:{id:true,name:true,email:true,role:true,status:true,tokenVersion:true}});
   if (!user || user.status!=='ACTIVE' || user.tokenVersion!==payload.ver) throw new UnauthorizedException();
   const roles=this.reflector.getAllAndOverride<Role[]>('roles',[ctx.getHandler(),ctx.getClass()]);
   if (roles && !roles.includes(user.role)) throw new ForbiddenException();
   request.user=user; return true;
 }
}
