import path from 'node:path'
import assert from 'node:assert/strict'
import {openKnowledgeImageV5} from '@knolo/core'
import {read,write,bytes,file,run,specs,hash} from './common.mjs'
import {plan} from '../src/planner.mjs'
import {evidenceFor} from '../src/evidence.mjs'
import {renderReport} from '../src/report.mjs'

export function evaluate(dir,base,capture) {
  const pathIn=(...parts)=>path.join(base,...parts)
  const pin=read(pathIn('pin.json'))
  const pack=pathIn('files.v5')
  const image=bytes(pack)
  assert.equal(hash(image),pin.sha256)
  const view=openKnowledgeImageV5(image)
  assert.equal(view.stateRoot,pin.stateRoot)
  const {events,sent,asOf}=read(file('fixtures','six-studios.json'))
  const {decisions,actions}=plan(events,sent,asOf)
  assert.deepEqual(decisions.map(d=>d.rule),specs.map(s=>s[0]))
  assert.deepEqual(actions.map(a=>a.key),['S01:welcome','S02:access','S02:week','S03:day'])
  const completed=[...sent,...actions.map(a=>a.key)]
  assert.deepEqual(plan(events,completed,asOf).actions,[])
  const rows=[]
  for(const d of decisions) {
    const bundlePath=pathIn(d.rule+'.receipt.json')
    const bundle=read(bundlePath)
    const command=name=>JSON.parse(run(dir,'cli','receipt',name,bundlePath,'--pack',pack))
    const verification=command('verify')
    assert.equal(verification.ok,true)
    assert.equal(verification.integrity,'record-and-replay')
    assert.equal(verification.decision,'allow')
    assert.equal(verification.receiptId,bundle.receipt.receiptId)
    const citation=command('cite')
    assert.equal(citation.pack.byteSha256,pin.sha256)
    assert.equal(citation.pack.stateRoot,pin.stateRoot)
    const evidence=evidenceFor(d.rule,bundle,view,pin)
    const output=pathIn(d.rule+'.check.json')
    const checks={verify:verification,cite:citation}
    if(capture)write(output,checks)
    else assert.deepEqual(checks,read(output))
    rows.push({...d,actions:actions.filter(a=>a.seat===d.seat).map(a=>a.kind),...evidence,
      citation:JSON.stringify(citation,null,2)})
    console.log(d.seat,d.rule,verification.integrity,verification.receiptId)
  }
  assert.equal(new Set(rows.map(r=>r.receiptId)).size,6)
  const report=renderReport({asOf,rows,pin}).replaceAll('\r\n','\n')
  if(capture)write(pathIn('review.html'),report)
  else assert.equal(bytes(pathIn('review.html')).toString('utf8').replaceAll('\r\n','\n'),report)
  console.log('6 verified rules, 4 action intents, 0 after recording success. No external actions.')
  return pin
}
