# 쌍궤도 첫 곡

대전의 첫 곡은 `web/twin-orbit/audio/opening-track.json`에서 정한다.
첫 곡은 대전 시드와 리플레이에 기록하지 않는다. 호스트와 상대방은 각자 소리를 조절한다.

- 공개 사이트에서 대전을 시작하면 `source`의 MP3를 배경음악으로 재생한다. 첫 화면에서는 춤만 미리 보여 준다.
- 현재 PoC 음원은 공개 미디어 브랜치 `media/lovesick-preview`의 단일 파일이다. 접근 제어가 없다. 배포 허가 확인은 진행 중이다. 공개 주소를 바꿔도 이미 배포한 파일과 Git 이력은 남을 수 있다.
- 곡을 바꿀 때는 새 `id`와 `title`, `artist`, `credit`, `seconds`, `source`를 함께 기록한다. 음악만 바꾸는 경우 `performance`를 null로 두면 일반 동작을 사용한다. 영상 파일은 `view` 기준 경로이며 투명 무음 WebM으로 만든다. `preview` 단위는 초다.
- `source`를 빈 문자열로 두면 온라인 음원 재생을 중단한다. 실패하면 내장 음악으로 넘어간다. 개인이 고른 파일은 해당 곡 ID와 브라우저에만 저장하며 서버로 보내지 않는다.
- 로컬 검수는 `/twin-orbit/?concert=lovesick`에서 진행한다. `?concert=off`는 기본 원격 음원을 건너뛴다. 영상은 설정에서 직접 선택한 경우에만 사용한다.
- `npm run test:browser -- twin-orbit-bgm.spec.js`가 교체와 오류 복구를 검사한다. 내장 테스트 음원을 쓰므로 외부 음원 서버가 필요 없다.
