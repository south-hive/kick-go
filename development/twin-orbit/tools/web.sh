#!/usr/bin/env bash
set -euo pipefail
version=0.2.121
wasm=wasm32-unknown-unknown
python3 tools/ruleset.py --check
mkdir -p target
if [[ ${1:-} == raw ]]; then
  # Explicit fallback for an offline toolchain. Never label this as a bindgen build.
  if [[ -f target/sysroot/lib/rustlib/$wasm/lib/libcore.rlib ]]; then
    export RUSTFLAGS="--sysroot=$PWD/target/sysroot"
  fi
  cargo build --release --locked --target "$wasm" --manifest-path crates/web/raw/Cargo.toml
  cp crates/web/raw/target/$wasm/release/orbit_raw.wasm target/engine_bg.wasm
  cp crates/web/raw/engine.js target/engine.js
  kind=raw
else
  if [[ ! -x $(command -v wasm-bindgen) || $(wasm-bindgen --version) != "wasm-bindgen $version" ]]; then
    echo "Requires wasm-bindgen-cli $version. Run cargo install wasm-bindgen-cli --version $version --locked" >&2
    exit 1
  fi
  cargo build --release --locked --target "$wasm" --manifest-path crates/web/Cargo.toml
  wasm-bindgen --target web --no-typescript --out-name engine --out-dir target crates/web/target/$wasm/release/orbit_web.wasm
  kind=bindgen
fi
mkdir -p dist/engine
cp -r ../../web/twin-orbit/. dist/
cp target/engine{.js,_bg.wasm} dist/engine/
touch dist/.nojekyll
echo "$kind" > dist/abi.txt
echo "dist/ · $kind"
