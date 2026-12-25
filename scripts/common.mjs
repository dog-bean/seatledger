import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const file = (...parts) => path.join(root,...parts)
export const bytes = p => fs.readFileSync(p)
export const read = p => JSON.parse(fs.readFileSync(p,'utf8'))
export function write(p,value) {
  fs.mkdirSync(path.dirname(p),{recursive:true})
  fs.writeFileSync(p,typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value,null,2)+'\n')
}
export const hash = b => createHash('sha256').update(b).digest('hex')
export const bins = Object.fromEntries(Object.entries({box:'knolo-box',cli:'knolo',mcp:'knolo-mcp'}).map(([pkg,n])=>[pkg,file('node_modules','@knolo',pkg,'bin',n+'.mjs')]))
export function scratch() {
  fs.mkdirSync(file('.scratch'), {recursive:true})
  return fs.mkdtempSync(file('.scratch','run-'))
}
export function isolated(dir) {
  const env = { HOME:dir,USERPROFILE:dir,GROK_HOME:dir,LANG:'C.UTF-8',TZ:'UTC',NO_COLOR:'1' }
  for (const k of ['SystemRoot','WINDIR','SystemDrive','PATH','TEMP','TMP','TMPDIR']) if (process.env[k]) env[k]=process.env[k]
  return env
}
export function run(dir,tool,...args) {
  return execFileSync(process.execPath,[bins[tool],...args],{encoding:'utf8',cwd:dir,env:isolated(dir),timeout:30000,windowsHide:true,stdio:['ignore','pipe','pipe']}).trim()
}
export const specs = [
  ['EARLY','01-early.md','advance registration'],
  ['WEEK','02-week.md','seven-day window'],
  ['DAY','03-day.md','final reminder'],
  ['HOLD_CANCELLED','04-cancelled.md','withdrawn reservation'],
  ['HOLD_UNPAID','05-unpaid.md','no settled event'],
  ['HOLD_STARTED','06-started.md','session underway']
]
export function build(dir) {
  const config=path.join(dir,'box.json')
  const output=path.join(dir,'built')
  const notes=path.join(dir,'rules')
  for (const [rule,f] of specs) {
    const p=file('rules',f)
    assert(fs.lstatSync(p).isFile(),f)
    const text=fs.readFileSync(p,'utf8').replaceAll('\r\n','\n')
    assert(text.startsWith('# '+rule+' | '))
    write(path.join(notes,f),text)
  }
  write(config,{output,grokHome:dir,agentId:'box',agents:['box'],sessionId:'seatledger-demo',autoRebuild:false,
    scopes:{files:{roots:[notes]},skills:{roots:[]},memory:{roots:[]},transcripts:{roots:[]}}})
  run(dir,'box','build','--config',config)
  const mcp=path.join(output,'knolo-mcp.json')
  const cfg=read(mcp)
  assert.equal(cfg.mounts.length,1)
  const image=path.join(output,'files.v5')
  assert(fs.statSync(image).isFile())
  return {cfg,mcp,output,image}
}
