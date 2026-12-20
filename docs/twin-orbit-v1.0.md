# 쌍궤도 v1.0 개발 인계

2026-12-20 · [플레이](https://kick-go.onrender.com/twin-orbit/) · [온라인 대전](https://kick-go.onrender.com/twin-orbit/?online=1) · [엔진 빌드와 증명](../development/twin-orbit/README.md) · [모바일 후속 작업](twin-orbit-mobile.md)

이 문서는 방 만들기 창에 경기 방식 선택을 추가한 시점의 통합판을 기준으로 한다. **게임 v1.0**, 틈의 오락실 패키지 1.8.2, Rust 크레이트 2.0.0, 리플레이 규칙 v4는 독립적으로 관리한다. 게임 표시 버전만 바꿀 때 기존 기록의 버전이나 판 크기를 바꾸지 않는다.

## 다시 시작하는 첫날

Node.js 22 이상에서 저장소 루트로 이동한다. 커밋된 WASM으로 바로 실행할 수 있다.

```sh
npm ci
npm start
```

[로컬 게임](http://localhost:8080/twin-orbit/)을 열고 두 번째 브라우저 프로필을 준비한다. 별도의 터미널에서 다음 검사를 실행한다.

```sh
npm test
npx playwright install chromium
npm run test:browser -- twin-orbit --reporter=line
```

1. 시작 화면의 v1.0과 테트로미노 7종 기본값을 확인한다. 컴퓨터 3단계를 시작해 방향키와 Space, Esc, 보드 아래 키 표시를 확인한다. 새 경기는 시드를 자동으로 바꾼다.
2. **경기 설정**에서 40줄 경쟁을 고르고 **온라인 대전**에서 모아치기로 바꾼다. 먼저 취소해 원래 설정이 남는지 확인한다. 다시 방을 만들어 초대 링크를 두 번째 창에 붙인다. 두 창에서 같은 방식과 목표를 확인하고 준비 완료를 누른다.
3. **시연 · 리플레이**에서 한 줄 방어, 연쇄 상쇄와 역공, 6줄 착탄을 확인한다. 같은 판의 재생 결과와 입력 기록이 일치해야 한다. 온라인 방과 진행 중인 경기는 서버 재시작 시 사라진다.

## 어디를 수정할까

| 작업 | 먼저 읽을 파일 |
|---|---|
| 시작 화면과 방 만들기 | [launcher.js](../web/twin-orbit/app/launcher.js), [room-setup.js](../web/twin-orbit/view/room-setup.js), [launcher.css](../web/twin-orbit/view/launcher.css) |
| 화면 전환과 입력 | [game.js](../web/twin-orbit/app/game.js), [controls.js](../web/twin-orbit/input/controls.js), [key-guide.js](../web/twin-orbit/view/key-guide.js) |
| 판, 고정, 공격, AI, 리플레이 | [Rust 엔진](../development/twin-orbit/crates/game/src/), [규칙 원본](../web/twin-orbit/game/rules-v4.json), [공통 함수](../development/twin-orbit/crates/rules/src/common.rs) |
| 상태 표시와 연출 | [view-model.js](../web/twin-orbit/view/view-model.js), [race.js](../web/twin-orbit/view/race.js), [flight.js](../web/twin-orbit/view/flight.js), [volley.js](../web/twin-orbit/view/volley.js) |
| 스테이지 셔플, 배경, 블록, 음악 | [stages](../web/twin-orbit/stages/), [blocks.js](../web/twin-orbit/view/blocks.js), [audio](../web/twin-orbit/audio/) |
| 동기화와 방 관리 | [timeline.js](../web/twin-orbit/online/timeline.js), [online.js](../web/twin-orbit/online/online.js), [서버](../server/twin-orbit/server.js) |
| 닉네임과 전적 | [클라이언트](../web/twin-orbit/online/records.js), [서버](../server/twin-orbit/records.js), [Supabase SQL](../server/twin-orbit/db/) |
| Rattle 계약과 증명 | [계약](../development/twin-orbit/verification/contracts.json), [생성한 모듈](../development/twin-orbit/verification/checked/src/common.rt), [AnTT](../development/twin-orbit/verification/checked/proofs/Lib.antt) |

## 유지할 동작

- 새 판은 10×20이다. 테트로미노 7종과 쌍궤도 6종을 전환할 수 있다. 새로고침하면 테트로미노로 돌아간다. 도구는 기본으로 꺼져 있다.
- 최종 점수 경기에서는 먼저 탈락한 쪽을 동결한다. 남은 쪽의 경기가 끝난 후 합산한다. 목표 경쟁은 20·40·100줄 또는 3,000·5,000·10,000점 선착순이다. 심장 박동 효과는 남은 목표를 강조한다.
- 기본 공방전은 두 줄 이상 지우면 한 줄을 보낸다. 나란히는 공격이 없다. 모아치기는 한 줄로 방어하고 n줄로 최대 n−1줄을 공격한다. 20줄이면 최대 19줄이다. 대기 중이거나 날아오는 공격을 먼저 상쇄한다. 기본 격발 키는 F, 한 기기 2P는 오른쪽 Shift다.
- 온라인에서는 양쪽이 60틱 기준으로 각자 진행한다. 로컬 예측과 화면 효과는 서버가 확정한 점수·공격·입력 기록을 덮어쓰지 않는다. 비행 시간은 방에서 정한 42~96틱으로 유지한다. 도착한 틱의 고정 처리가 끝난 뒤 예고에 넣는다. 모션 가속은 도착 틱을 바꾸지 않는다.
- 일시적인 지연은 상대 응답 대기와 시간 기준 재조정으로 처리한다. 15초 동안 경기가 진행되지 않으면 연결을 닫는다. 재생에는 기록된 입력을 사용한다. CPU전은 종류별 판수·승수만, 대인전은 상세 기록을 남긴다.

## 검증 결과와 재개할 일

| 검사 | 1.0 결과 |
|---|---|
| 웹 | Node.js 테스트 133건 및 Linux Chromium 쌍궤도 브라우저 테스트 25건 통과 |
| Rust | 33건 통과. 양쪽을 뒤집은 경기 사례와 행 압축 속성 포함 |
| Rattle | [V1~V3 및 모아치기 점수](../development/twin-orbit/evidence/proof.json) 통과. 6을 249로 바꾸는 고의 오류 거절. V4 압축은 속성 시험까지 완료 |
| 배포 WASM과 재빌드 WASM | [200개 입력 기록, 3,518,337틱](../development/twin-orbit/evidence/engines.json)에서 차이 0건. 바이너리의 이름 정보는 다르며 나머지 바이트는 동일 |
| 네이티브와 브라우저 | [6종](../development/twin-orbit/evidence/compare.json) 100건 종료. [7종](../development/twin-orbit/evidence/compare-four.json) 80건 종료, 20건 중단. 비교된 틱의 상태 차이는 0건 |
| 목표와 모아치기 | [목표 6개](../development/twin-orbit/evidence/goals.json), [상쇄 및 역공](../development/twin-orbit/evidence/burst.json) 일치 |

1. **테트로미노 장기전**부터 재현한다. 시드 81~100은 AI 5단계에서 108,000틱에 도달했다. [경기별 결과](../development/twin-orbit/evidence/matches-four.csv)를 확인한다. 비교기는 중단이 있으면 실패로 종료한다. 미완료 경기를 무승부나 성공으로 계산하지 않는다.
2. [모바일 점검표](twin-orbit-mobile.md)에 따라 실기기에서 터치, 가로 전환, 포커스 복귀, 지연을 점검한다. 이번 확인은 Linux Chromium과 화면 크기 에뮬레이션으로 진행했다. Windows Edge 및 macOS Safari도 별도 확인이 필요하다.
3. 운영판은 raw WASM이다. 표준 wasm-bindgen 빌드와 서버 호환 검사는 별도 과제다. 음원 출처와 Happy Song의 이용 권리 확인 상태는 [음악 크레딧](../web/twin-orbit/audio/music-credits.txt)에 기록했다.

## 운영과 복구

- Render는 My Workspace의 기존 `kick-go` 서비스에서 저장소 `main`을 사용한다. 여러 게임이 같은 서버를 쓴다. 쌍궤도만 복원하려면 1.0 기준 커밋의 경로별 차이를 검토해 새 커밋으로 적용한다. 공용 로비와 DB 변경은 따로 비교한다.
- Supabase 연결은 Render 환경에 둔다. [전적 설정과 SQL 적용 순서](../README.md#닉네임과-내-전적)를 따른다. 저장소에는 스키마와 RPC가 들어 있다. 운영 키와 사용자 데이터는 포함하지 않았다. 연결을 확인할 때는 서버 시작 로그와 전적의 서버 확정 표시를 확인한다.
- GitHub Pages는 정적 파일을 제공하고 온라인 경기는 WebSocket 서버가 처리한다. 배포 후 `/health`, `/twin-orbit/` 새로고침, 초대 링크, 설정 취소, 재생을 점검한다. 개발 중단 기간에도 기존 서비스는 계속 운영한다.
