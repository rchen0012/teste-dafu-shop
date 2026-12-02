const assert=require('node:assert/strict');
global.crypto=require('node:crypto').webcrypto;
const Queue=require('../../assets/manual-queue.js');
const snapshot={task:{status:'active'},orders:[{barcode:'00000001',estimate:10,estimateVersion:4,hasFilledEstimate:true}]};
const conflict={id:'estimate',status:409};
const cloud={outbox:[{id:'scan1',kind:'scan',barcode:'00000001'},{id:'estimate',kind:'estimate',barcode:'00000001',value:12,expectedVersion:2},{id:'scan2',kind:'scan',barcode:'00000001'},{id:'other',kind:'estimate',barcode:'00000002',value:20,expectedVersion:0}]};
const original=structuredClone(cloud);
assert.equal(Queue.estimateConflict(cloud,conflict,snapshot).local,12);
for(const keep of [true,false]){
 const next=Queue.resolveEstimate(cloud,'00000001',snapshot,keep);
 const op=next.outbox[1];assert.equal(op.value,keep?12:10);assert.equal(op.expectedVersion,4);assert.notEqual(op.id,'estimate');assert.match(op.reason,/本机 12 箱；云端 10 箱/);assert.match(op.reason,/\+2 箱/);
 assert.deepEqual(next.outbox.filter(x=>x.kind==='scan'),original.outbox.filter(x=>x.kind==='scan'));
 assert.deepEqual(next.outbox.at(-1),original.outbox.at(-1));assert.equal(next.conflict,null);
 assert.equal(Queue.estimateConflict(next,{id:op.id,status:409},snapshot).same,false,'a pending remark is not silently dropped');
}
assert.deepEqual(cloud,original);
const equal=structuredClone(cloud);equal.outbox[1].value=10;
assert.equal(Queue.estimateConflict(equal,conflict,snapshot).same,true);
assert.equal(Queue.estimateConflict(cloud,conflict,{...snapshot,task:{status:'archived'}}),null);
assert.throws(()=>Queue.resolveEstimate(cloud,'00000001',{...snapshot,task:{status:'archived'}},true));
console.log('PASS equal-value merge, manual choices with durable remarks, fresh versions, scan IDs preserved, archived protection');
