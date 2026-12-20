from pathlib import Path
import hashlib, json, re, subprocess
r = Path('reports')
def read(file):
    p = r/file
    return p.read_text() if p.exists() else ''
def data(name):
    return json.loads(read(name) or '{}')
def status(ok, ran):
    return '통과' if ok else ('실패' if ran else '미실행')
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest() if p.is_file() else '없음'

test, proof, comp, browser = read('test.log'), data('proof.json'), data('compare.json'), data('browser.json')
four = data('compare-four.json')
func = data('functions.json')
online = data('online.json')
game_ok = all(f'tests::t{i:02} ... ok' in test for i in range(1,11)) and 'FAILED' not in test and bool(browser)
proof_ok = all(proof.get(k) for k in ('V1','V2','V3','masks10','coordinates10','burstPoints','rejected'))
comp_ok = (func == {'native':'pass','rattle':'pass'} and comp.get('matches') == 100
           and comp.get('differences')==0 and not comp.get('aborted')
           and [comp.get(k) for k in ('v1','v2','v3')]==[65536,512,198] and comp.get('masks10') == 65536 and comp.get('coordinates10') == 264 and comp.get('burstPoints') == 256)
abi = Path('dist/abi.txt').read_text().strip() if Path('dist/abi.txt').exists() else '없음'
revision = subprocess.run(['git','rev-parse','HEAD'],text=True,capture_output=True).stdout.strip() or '로컬 작업본'
tests = re.findall(r'test result: ok. (\d+) passed',test)
verified = ' / '.join(browser.get('tests',[])) or 'npm run test:browser 실행 필요'
results = [
    '게임 실행 '+status(game_ok,bool(test and browser)),
    '공통 본문 증명 '+status(proof_ok,bool(read('verification.log'))),
    '실행 결과 비교 '+status(comp_ok,bool(func))+'(6종) / '+status(four.get('matches') == 100 and not four.get('aborted') and four.get('differences') == 0, bool(four))+'(7종)',
    '브라우저 시험 미실행(전체 대상 중 일부만 확인)',
]
msg = f"""{' / '.join(results)}

# 쌍궤도 v1.0 검증 기록

- 게임 {revision} · 공통 원본 SHA-256 `{digest(Path('crates/rules/src/common.rs'))}`
- Rattle `{proof.get('commit','미확인')}` · [도구 버전과 환경](doctor.log)
- 검사 배포물 `{abi}` · WASM SHA-256 `{digest(Path('dist/engine/engine_bg.wasm'))}`

## 게임과 증명

| 대상 | 결과 | 근거 |
|---|---|---|
| 네이티브 | {sum(map(int,tests))}건 통과 | [make test](test.log)에서 T01~T10의 좌우 교환 및 처리 순서 반전 포함 |
| V1 | {status(proof.get('V1'),bool(proof))} | 모든 u16 입력에 대해 새 판의 0~9열 반전과 1024 미만을 증명했다. 구형은 0~8열과 512 미만이다. |
| V2 | {status(proof.get('V2'),bool(proof))} | u8 전체와 도구 여부 양쪽에 대해 점수 또는 0을 반환함 |
| 모아치기 점수 | {status(proof.get('burstPoints'),bool(proof))} | 일반 0~20줄은 100 × n², 21~255는 0. 기존 V2 계약 보존 |
| V3 | {status(proof.get('V3'),bool(proof))} | 두 i16 좌표가 유효하면 0~199(구형 0~143)의 정확한 행 우선 인덱스, 이외에는 -1 |
| V4 | 형식 증명 미실행 | 확장 과제. make test에서 20행의 1,048,576가지와 16행의 65,536가지 삭제 행 선택과 비삭제 행 순서, 점유 수, 색상 이동을 검사 |
| 의도한 변형 | {status(proof.get('rejected'),bool(proof))} | 입력 6에서 원본 {proof.get('original','-')}, 변형 {proof.get('mutant','-')}. [거절된 증명 목표](mutant.log) |
| 참조 함수만 증명 | 해당 없음 | Rust AST에서 꺼낸 동일 본문으로 증명 |

V1~V3의 인자에는 명시적 사전 조건이 없다. V1의 열 범위는 모든 입력에 대한 사후 조건 안에 있다. 경기에서는 일반 고정으로 2줄 이상을 완성하고 H가 1~1022(구형 1~510)일 때에만 발신한다. V2는 일반 고정 시 삭제 수를 넘기고 도구 처리에서는 점수를 바꾸지 않는다. V3은 후보 좌표별로 음수 반환을 먼저 거부한 뒤에만 배열을 읽는다. [계약](../verification/contracts.json)과 [AnTT 증명](../verification/checked/proofs/Lib.antt)을 확인할 수 있다.

재현 명령은 `make test`, `make prove`다. [호환성 빌드](compat.log)와 [전체 증명](prove.log)은 별도 단계다. Rattle 검사 결과는 해당 계약 및 환경에만 적용된다. Rust 컴파일러, WASM 연결 코드, AI, 렌더링의 정확성까지 보증하지 않는다.

## 실행 결과 대조

[함수별 배치](functions.json) · [브라우저와 네이티브](compare.json) · [시드별 결과](matches.csv)

- 독립 계산 대비 Rust와 Rattle의 상태는 `{func}`이다. 브라우저에서 10×20의 V1 {comp.get('masks10',0):,}건, V2 {comp.get('v2',0):,}건, V3 {comp.get('coordinates10',0):,}건을 대조했다. 모아치기 점수 {comp.get('burstPoints',0):,}건도 비교했다. 이전 9×16의 V1 {comp.get('v1',0):,}건, V3 {comp.get('v3',0):,}건도 대조했다.
- 시드 1~100 중 {comp.get('matches',0)}경기가 종료됐다. 비교한 틱은 {comp.get('ticks',0):,}개, 검출된 상태 차이는 {comp.get('differences','미확인')}건이다. 중단 시드는 `{comp.get('aborted',[])}`이다.
- 양측 같은 단계로 시험해 결정론적 선택을 하는 3~5단계에서 좌우가 같은 수를 둘 수 있다. 비대칭 공격, 수신과 탈락은 T01~T10으로 별도 검사한다.
- `make compare`로 재현한다. 명령별 네트워크 제한이 있는 이 환경에서는 `make compare-data` 후 `npm run test:browser -- compare`로 나눠 실행했다. 중단 기준은 108,000틱이다. 결과 0은 무승부가 아닌 중단이며, 무승부는 3이다.

### 테트로미노 7종

[판 크기 비교](board-study.md) · [7종 선택](seven-menu.png) · [10×20 판](seven-board.png) · [7종 실행 결과](compare-four.json) · [시드별 결과](matches-four.csv)

- `make record-four` 후 `npm run test:browser -- compare-four`로 재현한다. {four.get('matches',0)}경기가 종료됐다. 중단한 시드까지 포함해 {four.get('ticks',0):,}틱을 비교했고 상태 차이는 {four.get('differences','미확인')}건이다.
- 중단 시드는 `{four.get('aborted',[])}`이다. 108,000틱 안에 두 판이 끝나지 않으면 시험 중단으로 기록하고 0이 아닌 종료 코드를 반환한다. 시간 제한은 자동 시험에만 적용된다.
- 두 조각 규칙 모두 `echo_row10`과 `index10`을 사용한다. 이전 9×16 기록은 `echo_row`와 `index`를 쓴다. 각 함수의 Rattle 계약은 판 크기별로 구분한다.

## 브라우저와 배포

| 대상 | 상태 | 근거 또는 미실행 원인 |
|---|---|---|
| Linux Chrome | {status(bool(browser),False)} | {browser.get('version','미확인')} 헤드리스, /twin-orbit/ 경로 |
| 모바일 Chrome 화면 에뮬레이션 | {status(bool(browser),False)} | 360×640과 640×360, Linux 엔진 |
| Windows Edge | 미실행 | Windows 환경 없음 |
| macOS Safari | 미실행 | macOS 환경 없음 |
| Android Chrome 실기 | 미실행 | 연결된 Android 기기 없음 |
| iOS Safari 실기 | 미실행 | 연결된 iOS 기기 없음 |

[브라우저 로그](browser.json) · [첫 탈락 후](survivor.png) · [시연 화면](attack.png) · [세로](mobile.png) · [가로](landscape.png) · [자동 전환](aurora.png) · [수동 전환](ember.png)

{verified}

### 온라인 대전

[온라인 검사](online.json) · [방 코드](room.png) · [2P 화면](online-mobile.png)

- 상태 {status(online.get('identical'), bool(online))} · {online.get('browser','미확인')} · 독립 브라우저 세션에서 {online.get('ticks',0)}틱 기록 대조
- {' / '.join(online.get('tests',[]))}
- 재현은 `npm run test:online`을 사용한다. 로컬 WebSocket 서버와 휴대폰 화면 에뮬레이션으로 확인했다. 실제 기기 간 네트워크와 외부 인터넷 접속은 미실행이다.

자동 재현은 `npm run test:browser`로 실행한다. 미실행 환경은 `make serve` 후 해당 환경에서 하위 경로를 열고 [수동 절차](../README.md#브라우저-인수-시험)를 따른다.

"""
if abi == 'raw':
    msg += """[make web](web.log)과 [make doctor](doctor.log)는 실패했다. 현재 세션에서 외부 다운로드가 제한되어 rustup의 WASM 표준 라이브러리와 wasm-bindgen CLI 0.2.121을 설치하지 못했다. 같은 Rust 커밋의 core와 compiler_builtins로 [make web-raw](web-raw.log)를 빌드했다. 제공한 dist와 위 비교 결과는 직접 연결 방식에 한정된다. 표준 연결 방식은 의존성을 설치하고 `make web && make compare && make browser`로 재검사한다.\n"""
msg += '\n독립판은 로컬에서 검증했다.\n'
if (r/'integration.md').exists():
    msg += '\n[kick-go 통합판의 배포와 스테이지 검사](integration.md)\n'
(r/'verification.md').write_text(msg)
print(msg.splitlines()[0])
