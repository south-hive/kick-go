# 쌍궤도 v1.0 엔진과 검증

[개발 인계](../../docs/twin-orbit/releases/v1.0.md) · [게임 화면](../../web/twin-orbit/) · [온라인 서버](../../server/twin-orbit/) · [검증 결과](evidence/)

`kick-go` 루트에서 `npm ci`와 `npm start`만으로 실행할 수 있다. 소스를 변경하거나 검증을 재현할 때 아래 단계를 사용한다. 별도 언급이 없으면 이 디렉터리에서 실행한다.

## 소스 구성

| 경로 | 역할 |
|---|---|
| [crates/rules/src/common.rs](crates/rules/src/common.rs) | Rust와 Rattle이 공유하는 행 변환, 좌표, 점수 함수의 원본 |
| [crates/game/src](crates/game/src/) | 틱 처리, AI, 모아치기, 상태 직렬화, 네이티브 리플레이 및 테스트 |
| [crates/web/raw](crates/web/raw/) | 현재 브라우저와 서버의 직접 WASM 인터페이스 |
| [crates/web/src](crates/web/src/) | wasm-bindgen 인터페이스 |
| [verification](verification/) | Bazel 설정, 계약, 생성된 Rust 방언 모듈과 AnTT 증명 |
| [tools](tools/) | 규칙과 증명 생성, 웹 빌드, 실험 및 비교 |
| [standalone](standalone/) | 독립 실행판 전용 파일. 아래 복원 명령으로 공통 소스와 합친다 |

## 엔진을 다시 만들 때

```sh
rustup toolchain install nightly-2026-08-15 --profile minimal --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN=nightly-2026-08-15
make test
make check-release
```

`make check-release`는 네이티브 테스트, `make web-raw`, 배포본과의 비교, 목표 6개와 모아치기 검사를 실행한다. Node.js 22 이상과 Python 3, GNU Make, Bash를 사용한다. 결과는 `reports/`, 빌드 결과는 `dist/`에 쓴다. 공개 중인 파일은 변경하지 않는다.

- [rules-v4.json](../../web/twin-orbit/game/rules-v4.json)이 규칙 원본이다. 바꾸면 `python3 tools/ruleset.py`로 Rust 상수를 재생성하고 저장된 리플레이와의 호환성을 검토한다. 기존 기록은 [sample.orb](../../web/twin-orbit/game/sample.orb)로 재현할 수 있다.
- 1.0은 표준 WASM 타깃 다운로드가 제한된 환경에서 Rust 소스의 동일 커밋으로 최소 sysroot를 만들었다. 재현하려면 `rustc -vV`의 commit-hash와 일치하는 rust-lang/rust 체크아웃을 준비하고 `bash tools/offline-sysroot.sh /path/to/rust` 후 `make check-release`를 실행한다. `target/sysroot`가 있으면 raw 빌드에서 우선 사용한다.
- WASM의 `name` 구역에 빌드 경로별 기호가 달라질 수 있다. [검사기](tools/check-release.mjs)는 두 SHA-256을 표시하고 이 구역 외 모든 바이트를 비교한다. 컴파일러나 sysroot가 달라 생기는 차이도 확인한다.
- `make web`은 wasm-bindgen-cli 0.2.121이 필요하다. 온라인 서버는 [배포용 WASM](../../web/twin-orbit/engine/engine_bg.wasm)의 raw export를 직접 사용한다. 다음 버전에서 엔진을 바꿀 때 `make web-raw`로 생성한 `engine.js`와 `engine_bg.wasm`을 함께 검토하고 적용한다. 서버를 재시작한 뒤 양쪽 입력과 재생을 확인한다.

## Rattle과 AnTT

x86-64 Linux, AVX2, gcc, Git, npm과 rustup 환경에서 진행한다. [설치 스크립트](../rattle)는 Rattle 커밋 `3237c1496bb7566637d2bacf51c67d8c984d4e56`, Bazelisk 1.28.1, Bazel 9.3.1을 사용한다. 처음에는 소스 부트스트랩에 수 시간이 걸릴 수 있다. `development/upstream`과 `development/.local`은 Git에 포함하지 않는다.

```sh
../rattle setup
../rattle doctor
make prove
```

`../rattle doctor`는 Rattle 환경을 확인한다. `make doctor`는 표준 WASM 타깃과 wasm-bindgen CLI까지 확인한다. 로컬 Rust 설치가 만들어지면 Makefile은 그 설치를 우선한다. 그 경우 표준 타깃도 같은 도구 체인에 설치한다.

[생성기](tools/generate.py)는 rustc AST로 공통 본문을 찾아 [계약](verification/contracts.json)을 삽입한다. `verification/dialect/src/common.rs`와 `verification/checked/src/common.rt`는 자동 생성한다. 본문 바이트 일치, Rust와 Rattle의 실행 결과, [AnTT 증명](verification/checked/proofs/Lib.antt)을 확인한다. 마지막으로 임시 사본의 XOR 상수를 바꾼다. 컴파일된 변형이 6에서 249를 반환하고 V1의 비트 반전 증명에서 거절되어야 통과한다.

V1~V3은 함수 입력 전체에서 검사한다. 열 번호의 범위는 사후 조건에 있다. 10×20과 구형 9×16 함수 모두 검증한다. V4 압축은 속성 테스트로 다룬다. 이 증명 범위에 브라우저, AI, 네트워크, 컴파일러 전체는 포함되지 않는다.

## 장기 비교

먼저 저장소 루트에서 `npm ci`와 `npx playwright install chromium`을 실행한다. 아래 명령은 이 디렉터리에서 시작한다.

```sh
make compare
make record-four
(cd ../.. && npm run test:browser -- --config development/twin-orbit/tools/compare.config.mjs --grep tetromino)
node tools/compare-engines.mjs ../../web/twin-orbit/engine/engine_bg.wasm dist/engine/engine_bg.wasm
```

- `make compare`는 6종 입력을 만들고 Rust, Rattle, 브라우저 결과를 비교한다. Rattle이 없으면 가능한 비교 후 실패로 끝난다. `make record-four`는 7종 입력을 만든다. 7종 비교는 1.0에서 시드 81~100의 시간 상한 도달로 실패한다. 중단과 상태 불일치는 각각 `reports/compare-four.json`, `reports/mismatch-four.json`에서 구분한다.
- 마지막 명령은 두 묶음의 기록이 모두 필요하다. 시드별로 양쪽 엔진의 모든 틱을 확인한다. 초기 버전의 검증 자료는 [evidence](evidence/)에 따로 보관했다. [판 크기 비교](../../docs/twin-orbit/design/board-size.md)도 참고할 수 있다.
- `.orb`는 리틀엔디언 u32 버전·시드·옵션 뒤에 틱당 1P와 2P의 u8 입력을 기록한다. 예를 들어 `cargo run --release --locked -p orbit-game -- replay < ../../web/twin-orbit/game/sample.orb > target/sample.bin`으로 상태 열을 얻는다.

## 독립 실행판과 음원

```sh
python3 tools/standalone.py target/standalone
cd target/standalone
npm ci
make web-raw
npm start
```

복원 대상은 새 경로를 지정한다. `standalone/`에는 공통 파일과 다른 화면·서버, 별도 의존성, 독립 배포 워크플로와 도구가 있다. 전적 서버까지 쓰려면 저장소 루트의 통합판을 사용한다. 독립판의 예전 보고서 생성기와 실험 도구는 개발 이력용이다. 1.0의 실제 증거는 이 폴더의 `evidence/`를 기준으로 한다.

음악 재생에는 커밋된 [음악 파일](../../web/twin-orbit/audio/)만 필요하다. 피아노 악보 변환기는 [score.py](standalone/tools/piano/happy/score.py)다. 레이싱 음원 제작 도구는 [tools/music](tools/music/)에 있다. `ORBIT_SAMPLES` 아래에 piano, bass-electric, guitar-acoustic, guitar-nylon 디렉터리와 44.1kHz 모노 16비트 WAV가 필요하다. 별도 출력 폴더에서 `shore.cjs`, `race.cjs`를 Node로 실행하고 libmp3lame이 있는 환경에서 `mp3.py`로 변환한다. 개인 녹음과 외부 샘플 라이브러리는 포함하지 않는다. [출처와 이용 권리 확인 항목](../../web/twin-orbit/audio/music-credits.txt)을 함께 확인한다.
