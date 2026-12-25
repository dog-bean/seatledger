import test from 'node:test'
import assert from 'node:assert/strict'
import {openKnowledgeImageV5} from '@knolo/core'
import {read,file,bytes,specs,hash} from '../scripts/common.mjs'
import {evidenceFor} from '../src/evidence.mjs'
import {renderReport} from '../src/report.mjs'
import {plan} from '../src/planner.mjs'

const pin=read(file('evidence','pin.json'))
const image=bytes(file('evidence','files.v5'))
const view=openKnowledgeImageV5(image)
const bundle=key=>read(file('evidence',key+'.receipt.json'))
test('committed image matches both pins',()=>{
  assert.equal(pin.sha256,hash(image))
  assert.equal(pin.stateRoot,view.stateRoot)
})
test('a genuine retrieval supporting a different decision is never enough',()=>{
  let accepted=0,rejected=0
  for(const [wanted] of specs)for(const [given] of specs) {
    const bind=()=>evidenceFor(wanted,bundle(given),view,pin)
    if(wanted===given) {
      assert.match(bind().receiptId,/^qr_/)
      accepted++
    } else {
      assert.throws(bind,/wrong supporting source/)
      rejected++
    }
  }
  assert.deepEqual([accepted,rejected],[6,30])
})
test('synthetic trace plans only the four expected actions, then none',()=>{
  const {events,sent,asOf}=read(file('fixtures','six-studios.json'))
  const out=plan(events,sent,asOf)
  assert.deepEqual(out.actions.map(a=>[a.cohort,a.kind]),[['Studio A','welcome'],['Studio B','access'],['Studio B','week'],['Studio C','day']])
  assert.deepEqual(plan(events.slice().reverse(),sent,asOf),out)
  assert.deepEqual(plan(events,[...sent,...out.actions.map(a=>a.key)],asOf).actions,[])
})
test('local report keeps user-facing values inert',()=>{
  const text='<b>sample</b>'
  const page=renderReport({asOf:text,rows:[{seat:text,cohort:text,rule:'DAY',actions:[text],citation:text,excerpt:text,receiptId:text}],pin})
  assert(!page.includes(text))
  assert(page.includes('&lt;b&gt;sample&lt;/b&gt;'))
  assert(!page.includes('<script'))
})
