import { BadRequestException, Body, Controller, Get, Param, Post, Patch, Delete, Query, Res, NotFoundException, ServiceUnavailableException, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role, Quality, AlertSeverity } from '@prisma/client';
import { Response } from 'express';
import { randomUUID } from 'crypto';
import { storeImage, readImage, removeImage } from './image-storage';
import * as bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { Actor, AccessGuard, AuthService, Db, Roles } from './security';
import { AlertDto, BatchDto, CameraDto, FruitDto, LoginDto, ReviewDto, TokenDto, UserDto } from './dto';
import { analytics } from './analytics';
const supervisors=[Role.ADMIN,Role.SUPERVISOR];
const safeUser={id:true,name:true,email:true,role:true,status:true,createdAt:true,updatedAt:true} as const;
function paging(page?:string,limit?:string){const p=Math.max(1,Math.min(100000,Number(page)||1)), take=Math.max(1,Math.min(100,Number(limit)||20)); return {skip:(p-1)*take,take};}
@Controller('health') export class HealthController {
 constructor(private db:Db){}
 @Get() async get(){await this.db.$queryRaw`SELECT 1`; return {status:'ok'};}
}
@Controller('auth') export class AuthController {
 constructor(private auth:AuthService){}
 @Post('login') login(@Body() d:LoginDto){return this.auth.login(d.email,d.password);}
 @Post('refresh') refresh(@Body() d:TokenDto){return this.auth.refresh(d.refreshToken);}
 @Post('logout') async logout(@Body() d:TokenDto){await this.auth.logout(d.refreshToken);return {ok:true};}
 @Get('me') @UseGuards(AccessGuard) me(@Actor() user:any){return {id:user.id,name:user.name,email:user.email,role:user.role};}
}
@Controller('users') @UseGuards(AccessGuard) @Roles(Role.ADMIN) export class UsersController {
 constructor(private db:Db){}
 @Get() list(@Query('page') p:string,@Query('limit') l:string){return this.db.user.findMany({...paging(p,l),select:safeUser,orderBy:{createdAt:'desc'}});}
 @Post() async create(@Body() d:UserDto,@Actor() actor:any){const user=await this.db.user.create({data:{name:d.name,email:d.email.toLowerCase(),role:d.role,passwordHash:await bcrypt.hash(d.password,12)},select:safeUser});await this.db.auditLog.create({data:{userId:actor.id,action:'USER_CREATE',entityType:'User',entityId:user.id}});return user;}
}
@Controller('inspections') @UseGuards(AccessGuard) export class InspectionsController {
 constructor(private db:Db){}
 @Get() list(@Actor() user:any,@Query('page') p:string,@Query('limit') l:string){return this.db.inspection.findMany({where:user.role===Role.OPERATOR?{userId:user.id}:{},...paging(p,l),orderBy:{createdAt:'desc'},include:{detections:{include:{fruitType:true}},batch:true}});}
 @Get('reviews/corrections.csv') @Roles(...supervisors) async corrections(@Res() res:Response){
   const items=await this.db.detection.findMany({where:{reviewStatus:'CORRECTED'},include:{inspection:true,fruitType:true},orderBy:{reviewedAt:'desc'},take:10000});
   const rows:any[][]=[['inspectionId','detectionId','modelVersion','originalFruit','originalQuality','confidence','correctedFruit','correctedQuality','reviewerId','reviewedAt','reviewNotes'],...items.map(x=>[x.inspectionId,x.id,x.inspection.modelVersion,x.fruitType?.code??'',x.originalQuality??'',x.confidence,x.correctedFruitType??'',x.correctedQuality??'',x.reviewedById??'',x.reviewedAt?.toISOString()??'',x.reviewNotes??''])];
   const csv=rows.map(row=>row.map(v=>`"${String(v).replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g,'""')}"`).join(',')).join('\r\n');
   res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="reviewed-corrections.csv"');res.send(csv);
 }
 @Get(':id') async get(@Param('id') id:string,@Actor() user:any){const item=await this.db.inspection.findFirst({where:{id,...(user.role===Role.OPERATOR?{userId:user.id}:{})},include:{detections:{include:{fruitType:true}},batch:true}}); if(!item)throw new BadRequestException('Inspection not found');return item;}
 @Post('frame') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10485760,files:1}}))
 async frame(@UploadedFile() file:Express.Multer.File){
  if(!file || !['image/jpeg','image/png','image/webp'].includes(file.mimetype))throw new BadRequestException('JPEG, PNG or WebP required');
  const body=new FormData();body.append('file',new Blob([new Uint8Array(file.buffer)],{type:file.mimetype}),'frame.jpg');
  try {const response=await fetch(`${process.env.AI_SERVICE_URL||'http://127.0.0.1:8100'}/predict/frame`,{method:'POST',body,signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error();return await response.json();}catch{throw new ServiceUnavailableException('AI inference unavailable');}
 }
 @Post('image') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10485760,files:1}}))
 async image(@UploadedFile() file: Express.Multer.File,@Actor() user:any,@Body('batchId') batchId?:string){
   if(!file || !['image/jpeg','image/png','image/webp'].includes(file.mimetype)) throw new BadRequestException('JPEG, PNG or WebP required');
   if(batchId){const batch=await this.db.inspectionBatch.findUnique({where:{id:batchId}});if(!batch || batch.status!=='OPEN' || (user.role===Role.OPERATOR && batch.operatorId!==user.id))throw new BadRequestException('Batch is unavailable');}
   const form=new FormData();form.append('file',new Blob([new Uint8Array(file.buffer)],{type:file.mimetype}),'inspection');
   let response:globalThis.Response; try{response=await fetch(`${process.env.AI_SERVICE_URL||'http://127.0.0.1:8100'}/predict/image?annotated=true`,{method:'POST',body:form,signal:AbortSignal.timeout(60000)});}catch{throw new ServiceUnavailableException('AI service unavailable');}
   if(!response.ok)throw new ServiceUnavailableException('AI inference unavailable or image rejected');
   const result:any=await response.json();
   if(!Array.isArray(result.detections) || result.detections.length>1000 || typeof result.modelVersion!=='string' || !Number.isFinite(result.inferenceTimeMs)) throw new ServiceUnavailableException('Invalid AI response');
   const fruits=await this.db.fruitType.findMany();const byCode=new Map(fruits.map(f=>[f.code,f.id]));const counts={FRESH:0,DAMAGED:0,ROTTEN:0,UNCERTAIN:0};
   const detections=result.detections.map((d:any)=>{const q=String(d.quality).toUpperCase() as Quality;const box=d.boundingBox; if(!Object.values(Quality).includes(q)||!byCode.has(d.fruitType)||!Number.isFinite(d.confidence)||d.confidence<0||d.confidence>1||!Array.isArray(box)||box.length!==4||box.some((n:any)=>!Number.isFinite(n)||n<0||n>1)||box[0]>box[2]||box[1]>box[3])throw new ServiceUnavailableException('Invalid AI detection'); const raw=String(d.rawQuality).toUpperCase() as Quality; if(!Object.values(Quality).includes(raw) || raw===Quality.UNCERTAIN) throw new ServiceUnavailableException('Invalid raw prediction'); const reason=d.uncertaintyReason; if(reason!==null && !['low_confidence','model_not_independently_validated','damage_class_not_supported'].includes(reason)) throw new ServiceUnavailableException('Invalid uncertainty reason'); counts[q]++;return {fruitTypeId:byCode.get(d.fruitType),qualityStatus:q,originalQuality:raw,uncertaintyReason:reason,confidence:d.confidence,boundingBox:box};});
   const annotated=typeof result.annotatedImageBase64==='string'?Buffer.from(result.annotatedImageBase64,'base64'):Buffer.alloc(0);
   if(annotated.length<3 || annotated.length>30000000 || annotated[0]!==0xff || annotated[1]!==0xd8 || annotated[2]!==0xff)throw new ServiceUnavailableException('Invalid annotated image');
   let originalPath:string|undefined, annotatedPath:string|undefined;
   try {
   originalPath=await storeImage(file.buffer, file.mimetype==='image/png'?'png':file.mimetype==='image/webp'?'webp':'jpg');
   annotatedPath=await storeImage(annotated,'jpg');
   return await this.db.$transaction(async tx=>{const inspection=await tx.inspection.create({data:{originalImagePath:originalPath,annotatedImagePath:annotatedPath,userId:user.id,batchId:batchId||undefined,sourceType:'IMAGE',totalFruits:detections.length,freshCount:counts.FRESH,damagedCount:counts.DAMAGED,rottenCount:counts.ROTTEN,uncertainCount:counts.UNCERTAIN,inferenceTimeMs:result.inferenceTimeMs,modelVersion:result.modelVersion,detections:{create:detections}},include:{detections:{include:{fruitType:true}}}});if(counts.ROTTEN)await tx.alert.create({data:{inspectionId:inspection.id,type:'ROTTEN_DETECTED',severity:AlertSeverity.WARNING,message:'Visible rotten fruit detected; review required.'}});await tx.auditLog.create({data:{userId:user.id,action:'INSPECTION_CREATE',entityType:'Inspection',entityId:inspection.id}});return inspection;});
   } catch(e) { if(originalPath)await removeImage(originalPath); if(annotatedPath)await removeImage(annotatedPath); throw e; }
 }
 @Get(':id/images/:kind') async imageFile(@Param('id') id:string,@Param('kind') kind:string,@Actor() user:any,@Res() res:Response){
   if(!['original','annotated'].includes(kind))throw new NotFoundException();
   const item=await this.db.inspection.findFirst({where:{id,...(user.role===Role.OPERATOR?{userId:user.id}:{})},select:{originalImagePath:true,annotatedImagePath:true}});
   const name=kind==='original'?item?.originalImagePath:item?.annotatedImagePath;
   if(!name)throw new NotFoundException('Image unavailable');
   try { const bytes=await readImage(name); res.setHeader('Content-Type',name.endsWith('.png')?'image/png':name.endsWith('.webp')?'image/webp':'image/jpeg');res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.send(bytes); } catch {throw new NotFoundException('Image unavailable');}
 }
 @Delete(':id/images') @Roles(...supervisors) async deleteImages(@Param('id') id:string,@Actor() user:any){
   const item=await this.db.inspection.findUnique({where:{id},select:{originalImagePath:true,annotatedImagePath:true}});if(!item)throw new NotFoundException('Inspection not found');
   await this.db.$transaction(async tx=>{await tx.inspection.update({where:{id},data:{originalImagePath:null,annotatedImagePath:null}});await tx.auditLog.create({data:{userId:user.id,action:'INSPECTION_IMAGES_DELETE',entityType:'Inspection',entityId:id}});});
   for(const name of [item.originalImagePath,item.annotatedImagePath])if(name)await removeImage(name);
   return {ok:true};
 }
 @Patch('detections/:id/review') @Roles(...supervisors) async review(@Param('id') id:string,@Body() d:ReviewDto,@Actor() user:any){
  if(d.reviewStatus==='PENDING')throw new BadRequestException('A review outcome is required');
  if(d.reviewStatus==='CORRECTED' && (!d.correctedQuality || !d.correctedFruitType || !d.reviewNotes?.trim()))throw new BadRequestException('Correction requires fruit, quality and reason');
  if(d.correctedFruitType && !await this.db.fruitType.findUnique({where:{code:d.correctedFruitType}}))throw new BadRequestException('Unknown fruit type');
  return this.db.$transaction(async tx=>{const prior=await tx.detection.findUnique({where:{id},include:{inspection:true,fruitType:true}});if(!prior)throw new NotFoundException('Detection not found');
    const item=await tx.detection.update({where:{id},data:{reviewStatus:d.reviewStatus,correctedQuality:d.reviewStatus==='CORRECTED'?d.correctedQuality:null,correctedFruitType:d.reviewStatus==='CORRECTED'?d.correctedFruitType:null,reviewNotes:d.reviewNotes??null,flagged:d.flagged??false,reviewedById:user.id,reviewedAt:new Date()}});
    await tx.auditLog.create({data:{userId:user.id,action:'DETECTION_REVIEW',entityType:'Detection',entityId:id,metadata:{inspectionId:prior.inspectionId,modelVersion:prior.inspection.modelVersion,originalFruit:prior.fruitType?.code??null,originalQuality:prior.originalQuality,previousReviewStatus:prior.reviewStatus,previousCorrection:prior.correctedQuality,previousCorrectedFruit:prior.correctedFruitType,previousReviewNotes:prior.reviewNotes,previousReviewerId:prior.reviewedById,previousReviewedAt:prior.reviewedAt?.toISOString()??null,reviewStatus:d.reviewStatus,correctedQuality:item.correctedQuality,correctedFruitType:item.correctedFruitType,reviewNotes:item.reviewNotes}}});return item;});} 
}
@Controller('batches') @UseGuards(AccessGuard) export class BatchesController {
 constructor(private db:Db){}
 @Get() list(@Actor() u:any){return this.db.inspectionBatch.findMany({where:u.role===Role.OPERATOR?{operatorId:u.id}:{},orderBy:{startedAt:'desc'},take:100,include:{fruitType:true,inspections:true}});}
 @Post() create(@Body() d:BatchDto,@Actor() u:any){return this.db.inspectionBatch.create({data:{...d,operatorId:u.id,batchNumber:`FV-${randomUUID()}`}});}
 @Post(':id/complete') @Roles(...supervisors) async complete(@Param('id') id:string,@Actor() u:any){return this.db.$transaction(async tx=>{const batch=await tx.inspectionBatch.findUnique({where:{id},include:{inspections:{include:{detections:true}}}});if(!batch||batch.status!=='OPEN'||!batch.inspections.length)throw new BadRequestException('An open batch with inspections is required');const detections=batch.inspections.flatMap(i=>i.detections);const outcomes=detections.map(d=>d.reviewStatus==='CORRECTED'?d.correctedQuality:d.reviewStatus==='APPROVED'?d.qualityStatus:null);const incomplete=!detections.length||batch.inspections.some(i=>!i.detections.length)||outcomes.some(q=>!q||q==='UNCERTAIN');const decision=incomplete?'REVIEW_REQUIRED':outcomes.some(q=>q==='ROTTEN'||q==='DAMAGED')?'FAIL':'PASS';const updated=await tx.inspectionBatch.update({where:{id},data:{status:'COMPLETED',completedAt:new Date(),decision}});await tx.auditLog.create({data:{userId:u.id,action:'BATCH_COMPLETE',entityType:'InspectionBatch',entityId:id}});return updated;});}
}
@Controller('analytics') @UseGuards(AccessGuard) export class AnalyticsController {
 constructor(private db:Db){}
 @Get('overview') async overview(@Actor() user:any){const where=user.role===Role.OPERATOR?{userId:user.id}:{};const [sum,inspections,cameras]=await Promise.all([this.db.inspection.aggregate({where,_sum:{totalFruits:true,freshCount:true,damagedCount:true,rottenCount:true,uncertainCount:true},_avg:{inferenceTimeMs:true}}),this.db.inspection.count({where}),this.db.camera.count({where:{status:'ONLINE'}})]);return {counts:sum._sum,averageInferenceMs:sum._avg.inferenceTimeMs,inspections,activeCameras:cameras};}
 @Get('dashboard') dashboard(@Actor() user:any,@Query('period') period?:string){return analytics(this.db,user,period || 'all');}
}
@Controller() @UseGuards(AccessGuard) export class CatalogController {
 constructor(private db:Db){}
 @Get('fruits') fruits(){return this.db.fruitType.findMany({orderBy:{name:'asc'}});}
 @Post('fruits') @Roles(Role.ADMIN) fruit(@Body() d:FruitDto){return this.db.fruitType.create({data:{...d,code:d.code.toLowerCase()}});}
 @Get('cameras') @Roles(...supervisors) cameras(){return this.db.camera.findMany({orderBy:{name:'asc'}});}
 @Post('cameras') @Roles(Role.ADMIN) camera(@Body() d:CameraDto){return this.db.camera.create({data:d});}
}
@Controller('alerts') @UseGuards(AccessGuard) @Roles(...supervisors) export class AlertsController {
 constructor(private db:Db){}
 @Get() list(){return this.db.alert.findMany({orderBy:{createdAt:'desc'},take:100});}
 @Patch(':id') async update(@Param('id') id:string,@Body() d:AlertDto,@Actor() u:any){return this.db.$transaction(async tx=>{const a=await tx.alert.update({where:{id},data:{status:d.status,acknowledgedById:u.id,resolvedAt:d.status==='RESOLVED'?new Date():null}});await tx.auditLog.create({data:{userId:u.id,action:'ALERT_UPDATE',entityType:'Alert',entityId:id,metadata:{status:d.status}}});return a;});}
}
@Controller('models') @UseGuards(AccessGuard) export class ModelsController {
 constructor(private db:Db){}
 @Get() list(){return this.db.modelVersion.findMany({orderBy:{createdAt:'desc'}});}
 @Get('service') async service(){try{const r=await fetch(`${process.env.AI_SERVICE_URL||'http://127.0.0.1:8100'}/model/info`,{signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error();const info=await r.json();const metricsResponse=await fetch(`${process.env.AI_SERVICE_URL||'http://127.0.0.1:8100'}/model/metrics`,{signal:AbortSignal.timeout(3000)});return {...info,evaluation:metricsResponse.ok?await metricsResponse.json():{available:false}};}catch{return {available:false,supportedClasses:[]};}}
}
@Controller('reports') @UseGuards(AccessGuard) @Roles(...supervisors) export class ReportsController {
 constructor(private db:Db){}
 @Get('inspections.xlsx') async excel(@Res() res:Response,@Actor() u:any){
   const items=await this.db.inspection.findMany({orderBy:{createdAt:'desc'},take:10000});
   const book=new ExcelJS.Workbook();book.creator='FreshVision AI';book.created=new Date();const sheet=book.addWorksheet('Inspections');
   sheet.addRow(['Visible appearance does not guarantee internal freshness, microbiological safety, or suitability for consumption.']);
   sheet.addRow(['Inspection ID','Created UTC','Total','Fresh','Damaged','Rotten','Uncertain','Model version']);
   sheet.getRow(2).font={bold:true};sheet.columns.forEach(c=>{c.width=22});
   for(const x of items)sheet.addRow([x.id,x.createdAt.toISOString(),x.totalFruits,x.freshCount,x.damagedCount,x.rottenCount,x.uncertainCount,x.modelVersion]);
   await this.db.report.create({data:{generatedById:u.id,reportType:'INSPECTIONS_XLSX',dateRange:{scope:'latest 10000'}}});
   res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition','attachment; filename="inspections.xlsx"');await book.xlsx.write(res);res.end();
 }
 @Get('inspections.pdf') async pdf(@Res() res:Response,@Actor() u:any){
   const items=await this.db.inspection.findMany({orderBy:{createdAt:'desc'},take:10000});
   const totals=items.reduce((a,x)=>({total:a.total+x.totalFruits,fresh:a.fresh+x.freshCount,damaged:a.damaged+x.damagedCount,rotten:a.rotten+x.rottenCount,uncertain:a.uncertain+x.uncertainCount}),{total:0,fresh:0,damaged:0,rotten:0,uncertain:0});
   await this.db.report.create({data:{generatedById:u.id,reportType:'INSPECTIONS_PDF',dateRange:{scope:'latest 10000'}}});
   res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="inspections.pdf"');
   const doc=new PDFDocument({margin:48});doc.pipe(res);doc.fontSize(20).text('FreshVision AI - Inspection report');doc.moveDown().fontSize(10).text('Generated: '+new Date().toISOString()).text('Scope: most recent 10,000 inspections');doc.moveDown().fontSize(12).text(`Inspections: ${items.length}    Fruits: ${totals.total}`).text(`Fresh: ${totals.fresh}    Damaged: ${totals.damaged}    Rotten: ${totals.rotten}    Uncertain: ${totals.uncertain}`);doc.moveDown().fontSize(9).text('Visible appearance does not guarantee internal freshness, microbiological safety, or suitability for consumption.');doc.moveDown().fontSize(12).text('Inspection details');
   for(const x of items)doc.fontSize(8).text(`${x.createdAt.toISOString()}  ${x.id}  Total ${x.totalFruits}  Fresh ${x.freshCount}  Damaged ${x.damagedCount}  Rotten ${x.rottenCount}  Uncertain ${x.uncertainCount}  Model ${x.modelVersion}`);
   doc.end();
 }
 @Get('inspections.csv') async csv(@Res() res:Response,@Actor() u:any){const items=await this.db.inspection.findMany({orderBy:{createdAt:'desc'},take:10000});const rows=[['id','createdAt','total','fresh','damaged','rotten','uncertain','modelVersion'],...items.map(x=>[x.id,x.createdAt.toISOString(),x.totalFruits,x.freshCount,x.damagedCount,x.rottenCount,x.uncertainCount,x.modelVersion])];const csv=rows.map(row=>row.map(v=>`"${String(v).replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g,'""')}"`).join(',')).join('\r\n');await this.db.report.create({data:{generatedById:u.id,reportType:'INSPECTIONS_CSV',dateRange:{scope:'latest 10000'}}});res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="inspections.csv"');res.send(csv);}
}
@Controller('audit-logs') @UseGuards(AccessGuard) @Roles(Role.ADMIN) export class AuditController {constructor(private db:Db){} @Get() list(){return this.db.auditLog.findMany({take:100,orderBy:{createdAt:'desc'}});}}
