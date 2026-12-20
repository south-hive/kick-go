"""Prepare a standalone Render repository using the already compiled WASM."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import os
import shutil

os.chdir(Path(__file__).resolve().parents[1])
stage = Path('target/render')
if stage.exists():
    shutil.rmtree(stage)
(stage / 'tools').mkdir(parents=True)
for name in ['package.json', 'package-lock.json', 'tools/server.mjs']:
    shutil.copyfile(name, stage / name)
shutil.copyfile('tools/render.yaml', stage / 'render.yaml')

# Bundle the synthesis code and note data, never the reference recording.
for path in Path('dist').rglob('*'):
    if not path.is_file() or path.is_symlink() or path.name == 'happysong.m4a':
        continue
    dest = stage / path
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, dest)

output = Path('twin-orbit-render.zip')
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for path in sorted(stage.rglob('*')):
        if path.is_file():
            archive.write(path, path.relative_to(stage))
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert {'dist/index.html', 'dist/engine/engine_bg.wasm', 'render.yaml',
            'dist/audio/tracks/coast.mp3', 'dist/audio/tracks/night.mp3', 'dist/game/rules-v4.json',
            'dist/audio/piano-worker.js', 'dist/audio/happy-score.js', 'dist/audio/piano.js',
            'package.json', 'package-lock.json', 'tools/server.mjs'} <= set(archive.namelist())
    assert not any(n.endswith(('.mp4','.m4a')) for n in archive.namelist())
print(output, output.stat().st_size, 'bytes')
