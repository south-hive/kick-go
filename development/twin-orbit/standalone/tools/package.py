"""Archive the standalone source, test evidence and playable build without caches."""
import os
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
os.chdir(root)
for file, folder in [('twin-orbit.zip', Path('.')), ('twin-orbit-web.zip', Path('dist'))]:
    with ZipFile(file, 'w', ZIP_DEFLATED) as archive:
        for current, dirs, files in os.walk(folder):
            dirs[:] = sorted(d for d in dirs if d not in ('.git', 'node_modules', 'target', '__pycache__')
                             and not (Path(current) / d).is_symlink())
            for name in sorted(files):
                p = Path(current) / name
                if p.is_symlink() or p.suffix == '.zip':
                    continue
                archive.write(p, (Path('twin-orbit') / p) if folder == Path('.') else p.relative_to(folder))
    with ZipFile(file) as archive:
        if archive.testzip() is not None:
            raise RuntimeError('Corrupt archive')
        assert any(n.endswith('engine_bg.wasm') for n in archive.namelist())
        print(file, len(archive.namelist()), Path(file).stat().st_size)
