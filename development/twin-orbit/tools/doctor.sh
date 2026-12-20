#!/usr/bin/env bash
set -u
result=0
check() {
    if ! "$@"; then echo "MISSING / FAILED  $*" >&2;result=1;fi
}
uname -sm
check test "$(uname -sm)" = 'Linux x86_64'
check grep -qw avx2 /proc/cpuinfo && echo 'AVX2 check complete'
free -h
if command -v rustup >/dev/null;then rustup --help | sed -n "1p";else result=1;fi
for tool in gcc cargo rustc node npm;do check "$tool" --version;done
check rustup target list --installed
check rustup target list --installed | grep -qx wasm32-unknown-unknown || { echo 'wasm32-unknown-unknown missing';result=1; }
if [[ "$(wasm-bindgen --version)" != 'wasm-bindgen 0.2.121' ]];then
 echo 'wasm-bindgen-cli 0.2.121 missing';result=1
else wasm-bindgen --version;fi
check python3 -c "import sys;sys.path.insert(0,'tools');from proof import require_compiler;require_compiler()"
if [[ -x ../tools/node_modules/@bazel/bazelisk/bazelisk-linux_amd64 ]];then
 node -p "'Bazelisk '+require('../tools/node_modules/@bazel/bazelisk/package.json').version"
else check bazel --version;fi
check tools/bazel version
exit "$result"
