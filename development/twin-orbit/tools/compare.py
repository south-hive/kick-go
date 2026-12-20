from pathlib import Path
import json,subprocess as sp,sys,shutil
import proof
reports=Path('reports')
target=Path('target')
def batch():
    expected=[sum(2**x for x in range(9) if h//(2**x)%2==0) for h in range(65536)]
    expected.extend(100*n*n if n<=16 and not t else 0 for n in range(256) for t in range(2))
    expected.extend(y*9+x if 0<=x<9 and 0<=y<16 else -1 for y in range(-1,17) for x in range(-1,10))
    expected.extend(100*n*n if n<=20 else 0 for n in range(256))
    expected.extend(sum(2**x for x in range(10) if h//(2**x)%2==0) for h in range(65536))
    expected.extend(y*10+x if 0<=x<10 and 0<=y<20 else -1 for y in range(-1,21) for x in range(-1,11))
    (target/'expected.json').write_text(json.dumps(expected))
    status={}
    for name,run in [('native',proof.native),('rattle',proof.dialect)]:
        try:
            run()
            actual=list(map(int,(target/(name+'.txt')).read_text().splitlines()))
            if len(actual)!=len(expected):raise ValueError(f'{len(actual)} outputs instead of {len(expected)}')
            for i,(a,e) in enumerate(zip(actual,expected)):
                if a!=e:raise ValueError(f'case {i}: {a} != {e}')
            status[name]='pass'
        except Exception as e:
            print(e,file=sys.stderr);status[name]=str(e)
    (reports/'functions.json').write_text(json.dumps(status,indent=2)+'\n')
    return all(s=='pass' for s in status.values())

def prepare():
    Path('fixtures').mkdir(exist_ok=True)
    (target/'tapes').mkdir(exist_ok=True,parents=True)
    (reports/'compare.json').unlink(missing_ok=True)
    (reports/'mismatch.json').unlink(missing_ok=True)
    shutil.copyfile('crates/rules/src/common.rs','verification/dialect/src/common.rs')
    ok=batch()
    proof.run(['cargo','build','--locked','--release','-p','orbit-game'])
    with (reports/'matches.csv').open('w') as f:
        f.write('seed,level,battle,tools,ticks,result,scoreA\n')
        f.flush()
        proof.run(['target/release/orbit-game','record','1','100'],stdout=f)
    for n in (1,41,81):shutil.copyfile(target/f'tapes/{n}.orb',f'fixtures/{n}.orb')
    return ok
if __name__=='__main__':
    ok=prepare()
    if '--prepare' not in sys.argv:
        result=sp.run(['npm','run','test:browser','--','--config','development/twin-orbit/tools/compare.config.mjs','--grep',' orbit$'], cwd='../..')
        ok=ok and result.returncode==0
    if not ok:sys.exit('Incomplete comparisons. See reports/functions.json and reports/compare.json.')
