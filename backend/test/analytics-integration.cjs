// Run only with DATABASE_URL pointing to an isolated, migrated test database.
const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');
const bcrypt=require('bcryptjs');
if (!process.env.DATABASE_URL || !new URL(process.env.DATABASE_URL).pathname.endsWith('_phase1_test')) throw Error('A dedicated _phase1_test database is required');
const db=new PrismaClient(); const base=process.env.TEST_API_URL || 'http://127.0.0.1:4103/api';
(async()=>{try{
 const password='test-only-password';
 const hash=await bcrypt.hash(password,4);
 const user=await db.user.create({data:{name:'Test',email:`${Date.now()}@example.test`,role:'OPERATOR',passwordHash:hash}});
 const other=await db.user.create({data:{name:'Other',email:`other-${Date.now()}@example.test`,role:'OPERATOR',passwordHash:hash}});
 const fruit=await db.fruitType.create({data:{name:'Test apple',code:`test-${Date.now()}`}});
 const make=(uid,date)=>db.inspection.create({data:{userId:uid,sourceType:'IMAGE',createdAt:date,totalFruits:1,uncertainCount:1,inferenceTimeMs:12,modelVersion:'test',detections:{create:{fruitTypeId:fruit.id,qualityStatus:'UNCERTAIN',originalQuality:'FRESH',confidence:.6,boundingBox:[0,0,1,1]}}}});
 const own=await make(user.id,new Date());const others=await make(other.id,new Date());await make(user.id,new Date(Date.now()-10*86400000));
 assert.equal((await fetch(base+'/analytics/dashboard')).status,401);
 const login=await fetch(base+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:user.email,password})});assert.equal(login.status,201);
 const token=(await login.json()).accessToken; const headers={authorization:`Bearer ${token}`};
 const detail=await fetch(`${base}/inspections/${own.id}`,{headers});assert.equal(detail.status,200);assert.equal((await detail.json()).id,own.id);
 assert.equal((await fetch(`${base}/inspections/${others.id}`,{headers})).status,400);
 for (const [period,count] of [['daily',1],['weekly',1],['monthly',2],['all',2]]) {const response=await fetch(`${base}/analytics/dashboard?period=${period}`,{headers});assert.equal(response.status,200);const result=await response.json();assert.equal(result.inspections,count);assert.equal(result.counts.uncertainCount,count);assert.equal(result.review.PENDING,count);assert.equal(result.trend.reduce((sum,x)=>sum+x.inspections,0),count);assert.equal(result.recent.length,count);assert.equal(result.recent[0].detections[0].qualityStatus,'UNCERTAIN');assert.equal(result.recent[0].detections[0].confidence,.6);assert.equal(result.recent[0].detections[0].reviewStatus,'PENDING');}
 assert.equal((await fetch(base+'/analytics/dashboard?period=invalid',{headers})).status,400);
 console.log('Isolated database: authentication, role scoping, periods and pending review passed.');
}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1});
