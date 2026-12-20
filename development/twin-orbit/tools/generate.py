"""Use the pinned rustc parser's Item and Block ranges, never search for braces."""
from pathlib import Path
import re, json, subprocess, sys
v = Path("verification")
src = Path("crates/rules/src/common.rs")
contracts = json.loads((v/"contracts.json").read_text())
def generate(path, target):
    tree = subprocess.check_output(["rustc", "-Zunpretty=ast-tree", str(path)], text=True)
    lines = path.read_bytes().splitlines(keepends=True)
    def offset(line, col):
        return sum(map(len, lines[:int(line)-1])) + len(lines[int(line)-1].decode()[:int(col)-1].encode())
    def span(item, indent):
        match = re.search(r"^ {%d}span: .*?:(\d+):(\d+): (\d+):(\d+) " % indent, item, re.M)
        a,b,c,d = match.groups()
        return offset(a,b), offset(c,d)
    raw = path.read_bytes()
    out = bytearray(b"#![dialect(Rust)]\n")
    blocks = []
    for item in tree.split("\n        Item {")[1:]:
        name = re.search(r"\n                    ident: (\w+)#", item)[1]
        start,end = span(item,12)
        block,stop = span(item.split("body: Some(",1)[1],28)
        assert stop == end and raw[block:block+1] == b"{"
        out += b"\n#[total]\n" + raw[start:block].rstrip() + b"\n"
        for clause in contracts[name]:
            out += ("    ensures { "+clause+" }\n").encode()
        blocks.append((name,len(out),raw[block:end]))
        out += raw[block:end]+b"\n"
    if [n for n,_,_ in blocks] != list(contracts): raise ValueError("unexpected function list")
    if "--check" not in sys.argv: target.write_bytes(out)
    saved = target.read_bytes()
    for name,start,block in blocks:
        if saved[start:start+len(block)] != block: raise ValueError(f"{name} body differs")
    if saved != out: raise ValueError(f"{target} differs")
    print(target, "byte comparison OK")
generate(src,v/"checked/src/common.rt")
copy = v/"dialect/src/common.rs"
if "--check" not in sys.argv: copy.write_bytes(src.read_bytes())
if copy.read_bytes()!=src.read_bytes(): raise ValueError("dialect copy differs")
if "--mutate" in sys.argv:
    raw = src.read_bytes()
    bad = raw.replace(b"0x01ff ^",b"0x00ff ^",1)
    if raw == bad: raise ValueError("mutation failed")
    path = v/"mutant/mutation.rs"
    path.write_bytes(bad)
    generate(path,v/"mutant/src/common.rt")
