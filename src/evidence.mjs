import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {specs,file} from '../scripts/common.mjs'

// A correctly signed-off retrieval can still concern the wrong policy.
// Compare the authorized chunk itself to the selected rule, not a keyword.
export function evidenceFor(rule,bundle,view,pin) {
  const spec=specs.find(row=>row[0]===rule)
  assert(spec,'unrecognized rule')
  const [,name,query]=spec
  const r=bundle.receipt
  assert.equal(view.stateRoot,pin.stateRoot)
  assert.equal(r.stateRoot,pin.stateRoot)
  assert.equal(r.byteSha256,pin.sha256)
  assert.equal(r.authorization.decision,'allow')
  assert.equal(r.authorization.principal,'box:reader')
  assert.equal(r.authorization.allowedHits.length,1)
  assert.equal(r.hitCount,1)
  assert.equal(r.match,'all')
  assert.deepEqual(r.queryResult.hits,r.authorization.allowedHits)
  const obj=view.getObject(r.authorization.allowedHits[0].objectId)
  assert.equal(obj.kind,'chunk')
  const raw=obj.bytes.toString('utf8').replaceAll('\r\n','\n')
  const split=raw.indexOf('\n\n')
  const note=readFileSync(file('rules',name),'utf8').replaceAll('\r\n','\n').trim()
  assert.equal(raw.slice(0,split).split('\n')[0],'source: rules/'+name,'wrong supporting source')
  assert.equal(raw.slice(split+2).trim(),note,'rule content differs')
  assert.equal(r.query,query)
  return {excerpt:note.slice(note.indexOf('\n')).trim(),receiptId:r.receiptId}
}
