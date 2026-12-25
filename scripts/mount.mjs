import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {bins,isolated} from './common.mjs'
import assert from 'node:assert/strict'

export async function mounted(dir,config,work) {
  const proc=spawn(process.execPath,[bins.mcp,'--config',config],{cwd:dir,env:isolated(dir),windowsHide:true,stdio:'pipe'})
  const finished=once(proc,'close')
  let stderr=''
  proc.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-1000)})
  const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]()
  const timer=setTimeout(()=>proc.kill(),30000)
  let id=0
  const emit=obj=>proc.stdin.write(JSON.stringify({jsonrpc:'2.0',...obj})+'\n')
  async function call(method,params) {
    emit({method,params,id:++id})
    while(true) {
      const {value,done}=await lines.next()
      if(done) throw new Error('MCP closed: '+stderr)
      const msg=JSON.parse(value)
      if(msg.id!==id) continue
      if(msg.error) throw new Error(JSON.stringify(msg.error))
      return msg.result
    }
  }
  try {
    await call('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'seatledger',version:'0.1.0'}})
    emit({method:'notifications/initialized'})
    const {tools}=await call('tools/list',{})
    assert(tools.some(t=>t.name==='knolo_search'))
    await work(async query=>{
      const reply=await call('tools/call',{name:'knolo_search',arguments:{query,imageIds:['files'],limit:1}})
      if(reply.isError)throw new Error(reply.content[0].text)
      return reply.structuredContent??JSON.parse(reply.content[0].text)
    })
  } finally {
    proc.stdin.end()
    await finished
    clearTimeout(timer)
  }
}
