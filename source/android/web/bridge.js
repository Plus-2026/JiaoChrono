let syncRevision=0,permissions={},receive;
const native={
 addEventListener(_,fn){receive=fn},
 postMessage(m){JiaoAndroid.post(JSON.stringify({...m,revision:syncRevision}))}
};
function jcReceive(r){
 if(r.data?.revision!=null)syncRevision=r.data.revision;
 receive({data:r})
}
if(!window.structuredClone)window.structuredClone=x=>JSON.parse(JSON.stringify(x));
if(!Object.hasOwn)Object.hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
if(!Array.prototype.at)Array.prototype.at=function(i){return this[i<0?this.length+i:i]};
