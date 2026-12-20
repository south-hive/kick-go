from pathlib import Path
import subprocess as sp,sys,shutil,hashlib,json

v=Path('verification')
reports=Path('reports')
rev='3237c1496bb7566637d2bacf51c67d8c984d4e56'
def run(args,log=None,**kwargs):
    print(' '.join(map(str,args)),flush=True)
    if not log:return sp.run(args,check=True,**kwargs)
    with (reports/log).open('wb') as f:
        r=sp.run(args,stdout=f,stderr=sp.STDOUT,**kwargs)
    if r.returncode:
        print((reports/log).read_text()[-3000:],file=sys.stderr)
        r.check_returncode()
    return r

def require_compiler():
    commit=sp.check_output(['git','-C','../upstream','rev-parse','HEAD'],text=True).strip()
    exe=Path('../upstream/rattle/build/rattle')
    if commit!=rev or not exe.is_file():raise RuntimeError('Need Rattle '+rev+' and its bootstrapped build/rattle')
    log=Path('../.local/bootstrap.log')
    digest=hashlib.sha256(exe.read_bytes()).hexdigest()
    if log.exists() and digest+'  build/rattle' not in log.read_text():raise RuntimeError('Compiler differs from bootstrap.log')
    print('Rattle',commit,digest)

def generate():
    run(['python3','tools/generate.py'])
    run(['python3','tools/generate.py','--check'])

def native():
    Path('target').mkdir(exist_ok=True)
    run(['rustc','--edition','2024',str(v/'dialect/src/main.rs'),'-o','target/batch'])
    with open('target/native.txt','wb') as out:run(['target/batch'],stdout=out)

def dialect():
    require_compiler()
    run(['tools/bazel','build','--jobs=4','//dialect'],'compat.log')
    with open('target/rattle.txt','wb') as out:run([str(v/'bazel-bin/dialect/dialect')],stdout=out)

if __name__=='__main__':
    status=reports/'proof.json'
    status.unlink(missing_ok=True)
    generate();native();dialect()
    run(['cmp','target/native.txt','target/rattle.txt'])
    run(['tools/bazel','build','--jobs=4','//checked'],'prove.log')
    mutant=v/'mutant'
    if mutant.exists():raise RuntimeError('verification/mutant already exists')
    try:
        shutil.copytree(v/'checked',mutant)
        run(['python3','tools/generate.py','--mutate'])
        main=mutant/'main.rs'
        main.write_text('mod mutation; fn main() { println!("{}", mutation::echo_row(6)); }')
        run(['rustc','-Adead_code',str(main),'-o','target/mutation'])
        result=sp.check_output(['target/mutation'],text=True).strip()
        if result!='249':raise RuntimeError('Unexpected mutant output '+result)
        with (reports/'mutant.log').open('w') as out:
            rc=sp.run(['tools/bazel','build','--jobs=4','//mutant:checked'],stdout=out,stderr=sp.STDOUT).returncode
        log=(reports/'mutant.log').read_text()
        if rc==0 or not all(t in log for t in ['Checking the theorem','common-echo_row','goal returns-clause','bit_xor 255','specs.test_bit','found 1 error']):
            raise RuntimeError('Expected rejection on V1 bit inversion only. See reports/mutant.log')
    finally:shutil.rmtree(mutant)
    status.write_text(json.dumps(dict(commit=rev,V1=True,V2=True,V3=True,burstPoints=True,masks10=True,coordinates10=True,original=505,mutant=249,rejected=True),indent=2)+'\n')
    print('V1 V2 V3 proved for both board sizes, 6 -> 249 mutation rejected on bit 8')
