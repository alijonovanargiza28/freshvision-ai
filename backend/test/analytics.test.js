const test = require('node:test');
const assert = require('node:assert/strict');
const { analytics } = require('../dist/analytics');
const { Role } = require('@prisma/client');

test('analytics scopes operators, preserves recorded counts and separates human corrections', async () => {
  const calls=[];
  const db={inspection:{findMany:async q=>{calls.push(q);return q.take ? [{id:'i'}] : [{id:'i',createdAt:new Date('2026-12-05T00:00:00Z'),totalFruits:2,inferenceTimeMs:20}]}},
    detection:{findMany:async q=>{calls.push(q);return [{inspectionId:'i',reviewStatus:'PENDING',qualityStatus:'UNCERTAIN',fruitType:{code:'apple'}},{inspectionId:'i',reviewStatus:'CORRECTED',qualityStatus:'FRESH',correctedQuality:'DAMAGED',correctedFruitType:'banana',fruitType:{code:'apple'}}]}},camera:{count:async()=>0}};
  const result=await analytics(db,{id:'operator-1',role:Role.OPERATOR},'weekly',new Date('2026-12-06T00:00:00Z'));
  assert.equal(calls[0].where.userId,'operator-1');
  assert.equal(calls[1].where.inspection.userId,'operator-1');
  assert.equal(result.counts.freshCount,1); assert.equal(result.counts.damagedCount,0);
  assert.equal(result.review.PENDING,1); assert.equal(result.corrected.DAMAGED,1);
  assert.deepEqual(result.fruits,{apple:1,banana:1}); assert.equal(result.averageInferenceMs,20);
  assert.equal(result.from,'2026-11-29T00:00:00.000Z');
});
test('invalid periods fail and empty analytics have no fabricated latency', async()=>{
  const db={inspection:{findMany:async()=>[]},detection:{findMany:async()=>[]},camera:{count:async()=>0}};
  await assert.rejects(()=>analytics(db,{id:'a',role:Role.ADMIN},'yearly'));
  const result=await analytics(db,{id:'a',role:Role.ADMIN},'daily');
  assert.equal(result.averageInferenceMs,null); assert.equal(result.counts.totalFruits,0);
});
