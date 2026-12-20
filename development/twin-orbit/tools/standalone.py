"""Reconstruct the optional single-game edition from shared sources and its overrides."""
from pathlib import Path
from shutil import copy2, copytree, ignore_patterns
import sys

root = Path(__file__).resolve().parents[1]
dest = Path(sys.argv[1]).resolve()
dest.mkdir(parents=True, exist_ok=False)
for file in ['Cargo.toml','Cargo.lock','.gitignore']:
    copy2(root/file, dest/file)
for folder in ['crates','verification','tools']:
    copytree(root/folder, dest/folder, ignore=ignore_patterns(
        'target','node_modules','__pycache__','bazel-*','mutant','samples',
        'standalone.py','compare.config.mjs','compare.spec.mjs','check-release.mjs'))
copytree(root.parents[1]/'web/twin-orbit', dest/'web', ignore=ignore_patterns('engine','records.js'))
copytree(root/'standalone', dest, dirs_exist_ok=True, ignore=ignore_patterns('node_modules','__pycache__'))
(dest/'.github/workflows').mkdir(parents=True)
(dest/'pages.yml').rename(dest/'.github/workflows/pages.yml')
(dest/'fixtures').mkdir()
copy2(dest/'web/game/sample.orb', dest/'fixtures/1.orb')
print(dest)
