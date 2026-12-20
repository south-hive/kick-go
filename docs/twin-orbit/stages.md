# 쌍궤도 스테이지와 경기 규칙

[게임 문서](README.md) · [스테이지 목록](../../web/twin-orbit/stages/stages.js)

`listen.html`에서 다섯 곡을 들을 수 있습니다. `listen.html?track=night`에서 **가속과 드리프트 듣기**를 누르면 38초부터 재생합니다. 게임 주소에 `?stage=night` 또는 `?stage=coast`를 붙이면 해당 스테이지로 시작합니다. 이미 고정한 배경·블록·음악은 유지됩니다.

| 음악 | 한 바퀴 | 연주 |
|---|---|---|
| Happy Song | 1분 31.2초 | 제공된 악보의 피아노 연주 |
| 별빛 왈츠 | 1분 32.16초 | 피아노 |
| 유성 열차 | 1분 31.39초 | 피아노 |
| 파도를 추월해 | 1분 45초 | 피아노·기타·베이스 |
| 레드라인 | 1분 39.24초 | 레이싱 EDM, 150 → 174 → 150 BPM |

레이싱 스테이지의 MP3는 재생할 때 또는 자동 전환 6초 전에 요청합니다. 음원 출처와 이용 조건은 `audio/music-credits.txt`에 있습니다.

경기 상단의 **스테이지 이름**을 누르면 경기 중에도 내 기기의 배경·블록·음악이 함께 바뀝니다. 경기 시드로 다섯 스테이지를 섞어 한 번씩 보여 준 뒤 다시 섞습니다. 마지막과 다음 첫 스테이지는 서로 다릅니다. 스테이지 이름을 눌러도 같은 순서를 따라갑니다. 자동 전환은 각 곡의 길이를 경기 틱으로 환산합니다. **설정 → 스테이지 설정**에서 항목별로 고정할 수 있습니다. 예를 들어 음악을 Happy Song으로 고정하면 배경과 블록만 순환합니다. 수동 전환 시점은 리플레이에 기록하지 않습니다. 다시 재생하면 첫 스테이지부터 현재 기기의 설정으로 표시합니다.

시드를 비우면 매 경기와 재대전 때 새 값을 뽑습니다. 직접 입력한 값은 이번 경기에만 씁니다. 온라인 재대전에서는 서버가 정한 값을 두 사람이 공유합니다. 기록 재생과 공격 시연은 원래 시드를 유지합니다.

| 역할 | 모듈 | 변경 범위 |
| --- | --- | --- |
| 경기 규칙 | `game/rules-v4.json`, `game/rules.js` | 규칙 버전, 모드, 속도, 도구, 공격과 네트워크 설정 |
| 입력 | `input/controls.js`, `input/input.js` | 키·터치 바인딩과 틱별 논리 입력 |
| 경기 실행 | `game/match-engine.js`, `engine/` (Rust/WASM) | 입력 적용과 기록, 상태 복사, 이벤트 발행 |
| 대전 동기화 | `online/online.js`, `online/timeline.js` | 방 입장, 공통 시각, 확정 입력과 로컬 진행 한도 |
| 화면 데이터 | `view/view-model.js` | 좌석 순서, 미리보기, 도착 시간, 결과표 계산 |
| 스테이지 | `stages/stages.js`, `stages/presentation.js` | 전환 시점과 조합, 사용자 설정, 출력 모듈 연결 |
| 출력 | `view/draw.js`, `view/blocks.js`, `stages/space.js`, `audio/music.js`, `view/effects.js` | 게임판, 스킨, 배경, 음악, 공격 연출 |
| 연결과 생명주기 | `app/game.js`, `app/listen.js` | 메뉴, 시작, 정지, 재개, 재생, 모듈 연결 |

음원 파일은 `audio/tracks/`, 글꼴은 `fonts/`, 예제 리플레이는 `game/sample.orb`에 있습니다. 화면 스타일은 `view/style.css`에서 관리합니다.

기존 요소를 조합한 스테이지 추가는 `stages/stages.js`의 `stages` 배열에 아래와 같은 항목 하나를 추가하면 됩니다. 새 자산을 만들면 배경은 `stages/space.js`에, 음악은 `stages/stages.js`의 `tracks`에 등록합니다.

```js
{ name: '새벽 항로', seconds: 30, sky: 'aurora', blocks: 'neon', music: 'happy' }
```

공격 연출은 `view/effects.js`에서 `attack` 이벤트를 구독합니다. 이벤트의 `tick`, `player`, `holes`, `delay`, `due`는 읽기 전용입니다. 연출을 교체해도 공격 도착과 방어 판정은 WASM에서 같은 틱에 실행됩니다.

위 파일은 `web/twin-orbit/`에 있습니다. Rust와 Rattle 소스는 [development/twin-orbit](../../development/twin-orbit/)에 있습니다. 판정 규칙을 변경할 때는 같은 규칙에서 생성한 WASM과 JSON을 함께 교체합니다. `npm run test:browser -- twin-orbit`로 서로 다른 스테이지에서의 입력 기록 일치와 연출 오류 격리를 확인합니다.
