// Dry-run by default. Run with --apply only after reviewing the cutoff and backups.
const {PrismaClient} = require('@prisma/client');
const {promises:fs} = require('fs');
const path = require('path');
const days = Number(process.env.IMAGE_RETENTION_DAYS || '90');
if (!Number.isInteger(days) || days < 1 || days > 36500) throw Error('IMAGE_RETENTION_DAYS must be an integer between 1 and 36500');
const apply = process.argv.includes('--apply');
const root = path.resolve(process.env.INSPECTION_STORAGE_DIR || path.resolve(process.cwd(), '../uploads/inspections'));
const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/;
const db = new PrismaClient();
(async()=>{
 const cutoff=new Date(Date.now()-days*86400000);
 const items=await db.inspection.findMany({where:{createdAt:{lt:cutoff},OR:[{originalImagePath:{not:null}},{annotatedImagePath:{not:null}}]},select:{id:true,originalImagePath:true,annotatedImagePath:true}});
 let cleaned=0;
 for(const item of items){
  const names=[item.originalImagePath,item.annotatedImagePath].filter(Boolean);
  if(names.some(name=>!valid.test(name)))throw Error('Unsafe stored image reference; cleanup stopped');
  if(!apply)continue;
  await db.$transaction(async tx=>{await tx.inspection.update({where:{id:item.id},data:{originalImagePath:null,annotatedImagePath:null}});await tx.auditLog.create({data:{action:'INSPECTION_IMAGES_RETENTION_DELETE',entityType:'Inspection',entityId:item.id,metadata:{retentionDays:days}}});});
  for(const name of names)await fs.unlink(path.join(root,name)).catch(e=>{if(e.code!=='ENOENT')throw e});
  cleaned++;
 }
 console.log(JSON.stringify({mode:apply?'apply':'dry-run',cutoff:cutoff.toISOString(),eligible:items.length,cleaned}));
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());
