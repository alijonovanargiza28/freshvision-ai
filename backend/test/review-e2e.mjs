// Integration test: isolated FreshVision database and real experimental model on test ports.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
const base=process.env.FRESHVISION_TEST_URL||'http://127.0.0.1:4101/api';
const adminSecret=fs.readFileSync('../.runtime/admin-secret','utf8').trim();
async function json(route,method='GET',body,token){const r=await fetch(base+route,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json()];}
const [loginStatus,admin]=await json('/auth/login','POST',{email:'admin@freshvision.local',password:adminSecret});assert.equal(loginStatus,201);
const adminHeaders={authorization:`Bearer ${admin.accessToken}`};
const suffix=randomBytes(8).toString('hex'), password=randomBytes(20).toString('hex'), email=`review-test-${suffix}@freshvision.local`;
assert.equal((await json('/users','POST',{name:'Review integration test',email,password,role:'OPERATOR'},admin.accessToken))[0],201);
const [operatorStatus,operator]=await json('/auth/login','POST',{email,password});assert.equal(operatorStatus,201);
const directory='../ml/datasets/exploratory-yolo/images/test',file=fs.readdirSync(directory).find(x=>/\.jpe?g$/i.test(x));assert.ok(file);
const [batchStatus,batch]=await json('/batches','POST',{supplierName:'Review integration test'},admin.accessToken);assert.equal(batchStatus,201);
const image=fs.readFileSync(path.join(directory,file)),form=new FormData();form.append('file',new Blob([image],{type:'image/jpeg'}),file);form.append('batchId',batch.id);
let r=await fetch(base+'/inspections/image',{method:'POST',headers:adminHeaders,body:form});assert.equal(r.status,201,await r.clone().text());const inspection=await r.json();assert.ok(inspection.detections.length);assert.ok(inspection.detections.every(x=>x.qualityStatus==='UNCERTAIN'&&x.originalQuality));
for(const kind of ['original','annotated']){r=await fetch(`${base}/inspections/${inspection.id}/images/${kind}`,{headers:adminHeaders});assert.equal(r.status,200);const bytes=Buffer.from(await r.arrayBuffer());assert.ok(bytes.length>100);if(kind==='original')assert.deepEqual(bytes,image);else assert.deepEqual([...bytes.subarray(0,3)],[255,216,255]);assert.equal((await fetch(`${base}/inspections/${inspection.id}/images/${kind}`)).status,401);assert.equal((await fetch(`${base}/inspections/${inspection.id}/images/${kind}`,{headers:{authorization:`Bearer ${operator.accessToken}`}})).status,404);}
const detection=inspection.detections[0],body={reviewStatus:'CORRECTED',correctedFruitType:detection.fruitType.code,correctedQuality:'UNCERTAIN',reviewNotes:'Integration test: no verified quality assertion'};
assert.equal((await json(`/inspections/detections/${detection.id}/review`,'PATCH',body,operator.accessToken))[0],403);
assert.equal((await json(`/inspections/detections/${detection.id}/review`,'PATCH',{...body,reviewNotes:''},admin.accessToken))[0],400);
const [reviewStatus,review]=await json(`/inspections/detections/${detection.id}/review`,'PATCH',body,admin.accessToken);assert.equal(reviewStatus,200);assert.equal(review.originalQuality,detection.originalQuality);assert.ok(review.reviewedAt);assert.equal(review.correctedQuality,'UNCERTAIN');
r=await fetch(base+'/inspections/reviews/corrections.csv',{headers:adminHeaders});assert.equal(r.status,200);assert.ok((await r.text()).includes(detection.id));assert.equal((await fetch(base+'/inspections/reviews/corrections.csv',{headers:{authorization:`Bearer ${operator.accessToken}`}})).status,403);
const [completeStatus,completed]=await json(`/batches/${batch.id}/complete`,'POST',{},admin.accessToken);assert.equal(completeStatus,201);assert.equal(completed.decision,'REVIEW_REQUIRED');
const [savedStatus,saved]=await json(`/inspections/${inspection.id}`,'GET',undefined,admin.accessToken);assert.equal(savedStatus,200);assert.equal(saved.detections[0].reviewStatus,'CORRECTED');
assert.equal((await fetch(`${base}/inspections/${inspection.id}/images`,{method:'DELETE',headers:adminHeaders})).status,200);assert.equal((await fetch(`${base}/inspections/${inspection.id}/images/original`,{headers:adminHeaders})).status,404);
console.log(JSON.stringify({status:'passed',inspectionId:inspection.id,checks:'real model inference, original and annotated retention, access denial, review correction persistence and export, conservative batch decision, authorized image deletion'}));
