import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {iou,track,newSession} from '../app/tracking.mjs';
test('matches a moving fruit once and assigns another ID to a separate fruit',()=>{
 const fruit={fruitType:'apple',boundingBox:[.1,.1,.4,.4]};let r=track(newSession(),[fruit],0);assert.equal(r.detections[0].trackingId,1);
 r=track(r.state,[{...fruit,boundingBox:[.12,.1,.42,.4]}],500);assert.equal(r.detections[0].trackingId,1);assert.equal(r.state.nextId,2);
 r=track(r.state,[fruit,{fruitType:'banana',boundingBox:[.6,.1,.9,.4]}],1000);assert.equal(r.detections[1].trackingId,2);assert.equal(iou(fruit.boundingBox,fruit.boundingBox),1);
});
