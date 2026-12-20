"""Run the same 7-bag and level-3 AI with two board sizes in disposable source trees."""
import csv
import shutil
import statistics
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
results = []
for width,height in [(9,16), (10,20)]:
    with TemporaryDirectory() as tmp:
        dst = Path(tmp)
        for name in ('Cargo.toml', 'Cargo.lock'):
            shutil.copy(root/name, dst/name)
        for crate in ['game','rules']:
            shutil.copytree(root/'crates'/crate, dst/'crates'/crate, ignore=shutil.ignore_patterns('target'))
        p = dst/'crates/game/src/ruleset.rs'
        p.write_text(p.read_text().replace('WIDTH: usize = 10;',f'WIDTH: usize = {width};')
                     .replace('HEIGHT: usize = 20;',f'HEIGHT: usize = {height};'))
        output = subprocess.check_output(['cargo','run','--quiet','--offline','--locked','--release','--example','size_study'], cwd=dst, text=True)
        rows = list(csv.reader(output.splitlines()))
        assert len(rows)==100 and all(row[:2]==[str(width),str(height)] for row in rows)
        results.extend(rows)
        medians = [statistics.median(int(r[i]) for r in rows) for i in (3,4,5)]
        print(width,height,'median ticks, pieces, lines', medians,'timeouts',sum(r[-1]=='false' for r in rows),flush=True)
with (root/'reports/size-study.csv').open('w') as f:
    w = csv.writer(f,lineterminator='\n')
    w.writerow(['columns','rows','seed','ticks','locked','lines','eliminated'])
    w.writerows(results)
