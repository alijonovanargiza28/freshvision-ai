// Real inference integration test against the isolated local stack; requires trained weights.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:3100/api/backend';
const secret=fs.readFileSync('../.runtime/admin-secret','utf8').trim();
let response=await fetch(base+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@freshvision.local',password:secret})});assert.equal(response.status,201);const {accessToken}=await response.json();const headers={authorization:`Bearer ${accessToken}`};
const dir='../ml/datasets/exploratory-yolo/images/test';const file=fs.readdirSync(dir).find(x=>/\.jpe?g$/i.test(x));assert.ok(file);
response=await fetch(base+'/analytics/overview',{headers});assert.equal(response.status,200);const before=await response.json();
const form=new FormData();form.append('file',new Blob([fs.readFileSync(path.join(dir,file))],{type:'image/jpeg'}),file);
response=await fetch(base+'/inspections/image',{method:'POST',headers,body:form});if(!response.ok)throw new Error(`Image inspection failed: HTTP ${response.status}: ${await response.text()}`);const inspection=await response.json();assert.equal(inspection.totalFruits,inspection.detections.length);assert.ok(inspection.modelVersion.startsWith('experimental-'));
response=await fetch(base+'/inspections/'+inspection.id,{headers});assert.equal(response.status,200);const saved=await response.json();assert.equal(saved.id,inspection.id);assert.equal(saved.totalFruits,inspection.totalFruits);
response=await fetch(base+'/analytics/overview',{headers});assert.equal(response.status,200);const after=await response.json();assert.equal(after.inspections,before.inspections+1);
console.log(JSON.stringify({status:'passed',image:file,inspectionId:inspection.id,modelVersion:inspection.modelVersion,totalFruits:inspection.totalFruits,inferenceTimeMs:inspection.inferenceTimeMs}));
