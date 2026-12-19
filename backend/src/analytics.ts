import { BadRequestException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Db } from './security';

export async function analytics(db: Db, user: {id:string;role:Role}, period = 'all', now = new Date()) {
  const days: Record<string, number> = {daily:1, weekly:7, monthly:30};
  if (period !== 'all' && !Object.prototype.hasOwnProperty.call(days, period)) throw new BadRequestException('Invalid period');
  const start = period === 'all' ? undefined : new Date(now.getTime() - days[period] * 86400000);
  const scope = user.role === Role.OPERATOR ? {userId:user.id} : {};
  const where = {...scope, ...(start ? {createdAt:{gte:start,lte:now}} : {createdAt:{lte:now}})};
  const [inspections, detections, cameras, recent] = await Promise.all([
    db.inspection.findMany({where,select:{id:true,createdAt:true,totalFruits:true,inferenceTimeMs:true}}),
    db.detection.findMany({where:{inspection:where},select:{inspectionId:true,qualityStatus:true,reviewStatus:true,correctedQuality:true,correctedFruitType:true,fruitType:{select:{code:true}}}}),
    db.camera.count({where:{status:'ONLINE'}}),
    db.inspection.findMany({where,orderBy:{createdAt:'desc'},take:8,select:{id:true,createdAt:true,totalFruits:true,freshCount:true,damagedCount:true,rottenCount:true,uncertainCount:true,modelVersion:true,inferenceTimeMs:true,sourceType:true,detections:{select:{id:true,qualityStatus:true,originalQuality:true,reviewStatus:true,correctedQuality:true,correctedFruitType:true,confidence:true,fruitType:{select:{name:true,code:true}}}}}}),
  ]);
  const counts = {totalFruits:0,freshCount:0,damagedCount:0,rottenCount:0,uncertainCount:0};
  const reviews:Record<string,number> = {PENDING:0,APPROVED:0,CORRECTED:0,REJECTED:0};
  const corrected:Record<string,number> = {FRESH:0,DAMAGED:0,ROTTEN:0,UNCERTAIN:0};
  const fruits:Record<string,number> = {}; const trend:Record<string,{inspections:number;fruits:number}> = {};
  let duration = 0, durations = 0; const dates = new Map<string,string>(); const inspectionDetections = new Map<string,number>();
  for (const item of inspections) {
    const day = item.createdAt.toISOString().slice(0,10); dates.set(item.id,day); trend[day] ??= {inspections:0,fruits:0}; trend[day].inspections++;
    if (Number.isFinite(item.inferenceTimeMs) && item.inferenceTimeMs >= 0) { duration += item.inferenceTimeMs; durations++; }
  }
  for (const d of detections) {
    counts.totalFruits++; const key = ({FRESH:'freshCount',DAMAGED:'damagedCount',ROTTEN:'rottenCount',UNCERTAIN:'uncertainCount'} as const)[d.qualityStatus]; counts[key]++;
    inspectionDetections.set(d.inspectionId,(inspectionDetections.get(d.inspectionId)||0)+1); const day=dates.get(d.inspectionId); if(day) trend[day].fruits++;
    reviews[d.reviewStatus] = (reviews[d.reviewStatus] || 0) + 1;
    if (d.reviewStatus === 'CORRECTED' && d.correctedQuality) corrected[d.correctedQuality]++;
    const fruit = d.reviewStatus === 'CORRECTED' && d.correctedFruitType ? d.correctedFruitType : d.fruitType?.code || 'unknown';
    fruits[fruit] = (fruits[fruit] || 0) + 1;
  }
  return {period, from:start?.toISOString() ?? null, to:now.toISOString(), counts, inspections:inspections.length, activeCameras:cameras,
    averageInferenceMs:durations ? duration/durations : null, inferenceSamples:durations, review:reviews, corrected,
    zeroDetectionInspections:inspections.filter(x=>!inspectionDetections.has(x.id)).length,
    fruits, trend:Object.entries(trend).sort(([a],[b])=>a.localeCompare(b)).map(([date,value])=>({date,...value})), recent};
}
