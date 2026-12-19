// Session-local IoU matching. Counts are provisional: occlusion can create new IDs.
export function iou(a,b){const x=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]));const y=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));const intersection=x*y;const area=q=>Math.max(0,q[2]-q[0])*Math.max(0,q[3]-q[1]);const union=area(a)+area(b)-intersection;return union>0?intersection/union:0}
export function track(previous,detections,now=Date.now()){
 const tracks=previous.tracks.filter(t=>now-t.seenAt<3000).map(t=>({...t}));const used=new Set();let nextId=previous.nextId;
 const output=detections.map(d=>{let match=null,best=.4;for(const t of tracks){if(used.has(t.id)||t.fruitType!==d.fruitType)continue;const score=iou(t.box,d.boundingBox);if(score>best){best=score;match=t}}if(match){match.box=d.boundingBox;match.seenAt=now}else{match={id:nextId++,fruitType:d.fruitType,box:d.boundingBox,seenAt:now};tracks.push(match)}used.add(match.id);return {...d,trackingId:match.id}});
 return {state:{tracks,nextId},detections:output};
}
export const newSession=()=>({tracks:[],nextId:1});
