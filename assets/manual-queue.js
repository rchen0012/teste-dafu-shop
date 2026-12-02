/* Durable local outbox. Upload is only initiated by the user's refresh gesture. */
var ManualQueue = class {
  static estimateConflict(cloud, conflict, snapshot) {
    const op=cloud.outbox.find(x=>x.id===conflict?.id);
    if(conflict?.status!==409||op?.kind!=='estimate'||snapshot?.task?.status!=='active')return null;
    const remote=snapshot.orders.find(x=>x.barcode===op.barcode);
    if(!remote)return null;
    const edits=cloud.outbox.filter(x=>x.kind==='estimate'&&x.barcode===op.barcode);
    return {op,remote,local:edits.at(-1).value,same:remote.hasFilledEstimate&&op.value===remote.estimate&&!op.reason};
  }
  static resolveEstimate(cloud, barcode, snapshot, keepLocal) {
    if(snapshot?.task?.status!=='active')throw new Error('任务已结束，不能修改预估');
    const remote=snapshot.orders.find(x=>x.barcode===barcode);
    const edits=cloud.outbox.filter(x=>x.kind==='estimate'&&x.barcode===barcode);
    if(!remote||!edits.length)throw new Error('冲突状态已变化，请重新上传核对');
    const next=structuredClone(cloud);let inserted=false;
    next.outbox=next.outbox.flatMap(op=>{
      if(op.kind!=='estimate'||op.barcode!==barcode)return [op];
      if(inserted)return [];
      inserted=true;
      const local=edits.at(-1).value;
      const reason='预估冲突备注：本机 '+local+' 箱；云端 '+remote.estimate+' 箱；本机比云端 '+(local-remote.estimate>0?'+':'')+(local-remote.estimate)+' 箱；人工选择'+(keepLocal?'本机':'云端')+'预估。';
      return [{...op,id:crypto.randomUUID(),value:keepLocal?local:remote.estimate,expectedVersion:remote.estimateVersion,reason}];
    });
    next.conflict=null;next.remote=snapshot;return next;
  }
  static replay(orders, operations) {
    const result=structuredClone(orders);
    for(const b of operations){
      let o=result.find(o=>o.barcode===b.barcode);
      if(!o&&b.kind==='scan'){o={barcode:b.barcode,actual:0,estimate:0,hasFilledEstimate:false,version:0,actualVersion:0,estimateVersion:0};result.unshift(o);}
      if(!o)continue;
      if(b.kind==='scan'||b.kind==='adjust')o.actual+=b.kind==='scan'?1:b.value;
      if(b.kind==='estimate'){o.estimate=b.value;o.hasFilledEstimate=true;}
      if(b.kind==='done')o.done=!!b.value;
      if(b.kind==='abnormal')o.abnormal=b.value===undefined?true:!!b.value;
    }
    return result;
  }
  static enqueue(cloud, entries) {
    const next=structuredClone(cloud);
    for(const entry of entries)next.outbox.push({id:crypto.randomUUID(),...entry,clientTime:new Date().toISOString()});
    return next;
  }
};
if(typeof module!=='undefined')module.exports=ManualQueue;
