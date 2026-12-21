// Release import runs on an authorized workstation. Public builds verify the
// lock and the filtered runtime files offline, without a private GitHub token.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtemp,readFile,writeFile,rm,rename} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const repo='cromshield-hub/resources'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const dir=join(root,'web/twin-orbit')
const lockPath=join(root,'resources-lock.json')
const manifest='opening-track.json'
const tagPattern=/^concert-v[0-9]+\.[0-9]+\.[0-9]+$/
const sha=data=>createHash('sha256').update(data).digest('hex')
const asJSON=b=>JSON.parse(b.toString('utf8'))
const target=name=>name===manifest?join(dir,'audio',name):join(dir,'view',name)

export async function checkFiles(read,tag){
  assert(tagPattern.test(tag),'Expected concert-vMAJOR.MINOR.PATCH')
  const config=await read(manifest)
  const track=asJSON(config),v=track.performance
  assert.equal(track.release,tag)
  assert.equal(track.schema,1)
  assert.match(track.revision,/^[a-z][a-z0-9-]{0,62}$/)
  assert.equal(v.file,'./'+track.revision+'.webm')
  assert.equal(v.poster,'./'+track.revision+'.png')
  assert.equal(new URL(track.source).protocol,'https:')
  assert.equal(new URL(track.credit).protocol,'https:')
  assert(track.seconds>0&&track.volume>0&&track.volume<=1)
  assert(v.width>0&&v.height>0&&v.fps>0)
  assert(v.cues.every(c=>/^[a-z][a-z0-9-]*$/.test(c.id)&&c.seconds>=0&&c.seconds<track.seconds))
  const files=new Map([[manifest,config]])
  for(const [path,hash] of [[v.file,v.sha256],[v.poster,v.posterSha256]]){
    const name=path.slice(2)
    const bytes=await read(name)
    assert.equal(sha(bytes),hash,'Corrupt or mixed release file '+name)
    files.set(name,bytes)
  }
  return {lock:{schema:1,repository:repo,tag,manifestSha256:sha(config)},files}
}
export async function verify(){
  const lock=asJSON(await readFile(lockPath))
  const result=await checkFiles(n=>readFile(target(n)),lock.tag)
  assert.deepEqual(result.lock,lock,'Reimport the concert from resources. No hand edits in web/.')
  return lock.tag
}

async function acquire(tag,mode){
  assert(tagPattern.test(tag),'Expected concert-vMAJOR.MINOR.PATCH')
  const workspace=await mkdtemp(join(tmpdir(),'twin-orbit-concert-'))
  try{
    let base=workspace
    const run=(program,args)=>execFileSync(program,args,{cwd:workspace,stdio:'inherit',timeout:180000})
    if(mode==='--git'){
      // A sparse clone of the exact signed-in release tag also works without gh.
      const link='git@github.com:'+repo+'.git'
      run('git',['clone','-q','--filter=blob:none','--depth','1','--single-branch','--no-checkout','--branch',tag,link,'package'])
      run('git',['-C','package','checkout','refs/tags/'+tag,'--','releases/concert'])
      base=join(workspace,'package/releases/concert')
    }else{
      assert(!mode||mode==='--release','Expected --release or --git')
      run('gh',['release','download',tag,'--repo',repo,'--pattern','opening-track.json','--pattern','*.webm','--pattern','*.png','--pattern','SHA256SUMS'])
    }
    const read=name=>readFile(join(base,name))
    const result=await checkFiles(read,tag)
    const sums=[...result.files].map(([name,bytes])=>sha(bytes)+'  '+name+'\n').join('')
    assert.equal((await read('SHA256SUMS')).toString(),sums,'Release manifest mismatch')
    return result
  }finally{
    // Only our temporary clone, never a caller-supplied worktree.
    await rm(workspace,{recursive:true,force:true})
  }
}
async function replace(path,bytes){
  const temp=path+'.incoming-'+process.pid
  await writeFile(temp,bytes,{flag:'wx'})
  await rename(temp,path)
}
async function main(){
  const [tag,mode]=process.argv.slice(2)
  if(tag==='--check')return console.log('Verified',repo,await verify())
  const {lock,files}=await acquire(tag,mode)
  for(const [name,bytes] of files)if(name!==manifest)await replace(target(name),bytes)
  await replace(target(manifest),files.get(manifest))
  await replace(lockPath,JSON.stringify(lock,null,2)+'\n')
  console.log('Installed and verified',repo,await verify())
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main()
