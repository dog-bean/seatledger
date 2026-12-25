import path from 'node:path'
import assert from 'node:assert/strict'
import {build,scratch,bytes,file,write,read,run,specs} from './common.mjs'
import {mounted} from './mount.mjs'
import {evaluate} from './audit.mjs'

const dir=scratch()
const {cfg,mcp}=build(dir)
const out=path.join(dir,'evidence')
const result=JSON.parse(run(dir,'box','export','--config','box.json','--out','exported','--license','Apache-2.0','--scope','files'))
assert.equal(result.ok,true)
assert.deepEqual(result.findings,[])
assert.deepEqual(result.overrides,[])
assert.equal(result.images.length,1)
assert.equal(result.images[0].chunks,6)
const {sha256,stateRoot}=cfg.mounts[0]
write(path.join(out,'files.v5'),bytes(path.join(dir,'exported','files.v5')))
write(path.join(out,'pin.json'),{sha256,stateRoot})
await mounted(dir,mcp, async search=>{
  for(const [rule,,query] of specs){
    const answer=await search(query)
    assert.equal(answer.hits.length,1,rule)
    const hit=answer.hits[0]
    assert.equal(hit.match,'all',rule)
    assert.equal(hit.stateRoot,stateRoot)
    const bundle=path.join(out,rule+'.receipt.json')
    run(dir,'cli','receipt','export',hit.receiptId,'--config',mcp,'--out',bundle)
    assert.equal(read(bundle).receipt.authorization.allowedHits[0].objectId,hit.objectId)
  }
})
const pin=evaluate(dir,out,true)
assert.deepEqual(pin,read(file('evidence','pin.json')))
console.log('Independent rebuild matched the published pin. New output in',path.relative(file(),out))
