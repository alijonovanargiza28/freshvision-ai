import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
const db=new PrismaClient();
async function main(){
 for(const code of ['apple','banana','orange','strawberry','grape','peach']) await db.fruitType.upsert({where:{code},update:{},create:{code,name:code[0].toUpperCase()+code.slice(1)}});
 const email=process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase(), password=process.env.SEED_ADMIN_PASSWORD;
 if(!email || !password || password.length<12) throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (minimum 12 characters)');
 await db.user.upsert({where:{email},update:{},create:{email,name:process.env.SEED_ADMIN_NAME || 'Administrator',passwordHash:await bcrypt.hash(password,12),role:Role.ADMIN}});
}
main().finally(()=>db.$disconnect());
