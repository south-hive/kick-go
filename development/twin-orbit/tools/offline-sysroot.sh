#!/usr/bin/env bash
# Reproduce the minimal wasm sysroot from an existing checkout of rust-lang/rust.
set -euo pipefail
commit=$(rustc -vV | awk '/commit-hash:/ {print $2}')
src=$(realpath "${1:?pass the path to a rust-lang/rust checkout}")
[[ "$(git -C "$src" rev-parse HEAD)" == "$commit" ]] || { echo "Use Rust source $commit" >&2; exit 1; }
wasm=wasm32-unknown-unknown
root="$PWD/target/sysroot"
lib="$root/lib/rustlib/$wasm/lib"
mkdir -p "$lib"
flags=(--target "$wasm" --crate-type rlib --edition 2024 -Copt-level=2 -Cpanic=abort --out-dir "$lib")
rustc "${flags[@]}" "$src/library/core/src/lib.rs" --crate-name core
rustc "${flags[@]}" --sysroot "$root" --cfg 'feature="compiler-builtins"' --cfg 'feature="mem"' \
 --cfg 'feature="unmangled-names"' --cfg 'feature="arch"' \
 "$src/library/compiler-builtins/compiler-builtins/src/lib.rs" --crate-name compiler_builtins
