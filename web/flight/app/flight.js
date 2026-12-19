(() => {
  'use strict';
  const M = FlightModel, $ = id => document.getElementById(id), canvas = $('flight-canvas');
  const STORAGE = 'crimson-flight:v1', clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  let saved;
  try { saved = JSON.parse(localStorage.getItem(STORAGE)); } catch { saved = null; }
  const profile = M.profile(saved);
  const TUNING_STORAGE = 'crimson-flight:tuning:v1';
  let savedTuning;
  try { savedTuning = JSON.parse(localStorage.getItem(TUNING_STORAGE)); } catch {}
  let tuning = M.tuning(savedTuning);
  let run, paused = false, last = 0, accumulator = 0, charge = null, drag = null, sound = false, audio;
  let lastCollected = 0, lastHit = 0;
  const keys = new Set(), fingers = new Set(), diveFingers = new Set();
  const damianeArt = new Image();
  damianeArt.onload = () => { canvas.dataset.damianeArt = 'ready'; characterUI(); };
  damianeArt.src = 'assets/damiane-sprites-v2.png';
  const picture = new Image(); picture.src = 'assets/pywel-panorama.png';
  const set = (id, text) => { if ($(id).textContent !== String(text)) $(id).textContent = text; };
  const number = x => Math.floor(x).toLocaleString('ko-KR');
  const scene = createFlightScene(canvas, M, damianeArt, picture, number);
  function save() {
    try { localStorage.setItem(STORAGE, JSON.stringify(profile)); return true; }
    catch { set('flight-save-status', '브라우저 저장이 차단되어 이번 기록은 창을 닫으면 사라집니다.'); return false; }
  }
  for (const param of M.TUNING) {
    const label = document.createElement('label');
    label.innerHTML = `<span>${param.name} <small>${param.unit}</small></span><input id="tune-${param.id}" type="number" min="${param.min}" max="${param.max}" step="any" required aria-describedby="tune-help-${param.id}"><small id="tune-help-${param.id}">${param.help}</small>`;
    $('tuning-fields').append(label);
  }
  function tuningUI() {
    for (const param of M.TUNING) $('tune-' + param.id).value = +tuning[param.id].toFixed(6);
  }
  function applyTuning(next) {
    tuning = M.tuning(next); tuningUI(); reset();
    try { localStorage.setItem(TUNING_STORAGE, JSON.stringify(tuning)); set('tuning-status', '튜닝 저장 완료 · 새 설정으로 도약하세요.'); }
    catch { set('tuning-status', '설정은 적용됐지만 브라우저 저장이 차단되어 새로고침하면 사라집니다.'); }
  }
  $('tuning-form').onsubmit = e => {
    e.preventDefault();
    if (!$('tuning-form').reportValidity()) return;
    applyTuning(Object.fromEntries(M.TUNING.map(p => [p.id, $('tune-' + p.id).valueAsNumber])));
  };
  $('tuning-defaults').onclick = () => applyTuning();
  $('tuning-retry').onclick = () => { reset(); set('tuning-status', '적용 중인 설정으로 다시 시작합니다. 입력한 미적용 값은 적용 버튼을 눌러주세요.'); };
  $('progress-reset').onclick = () => {
    const wasPaused = paused;
    if (['flying', 'sliding'].includes(run.phase)) { paused = true; release(); }
    const confirmed = window.confirm('은화, 모든 강화, 최고 기록과 비행 횟수를 지우고 처음부터 시작할까요? 캐릭터와 튜닝은 유지됩니다.');
    if (!confirmed) { paused = wasPaused; last = 0; return; }
    Object.assign(profile, M.profile({ character: profile.character }));
    const stored = save(); reset();
    if (stored) set('flight-save-status', '진행사항 초기화 완료 · 은화와 강화 없이 새로 시작합니다.');
    set('tuning-status', '진행사항을 초기화했습니다. 캐릭터와 튜닝은 유지됩니다.');
  };
  tuningUI();
  if (savedTuning) set('tuning-status', '이 브라우저에 저장된 튜닝을 불러왔습니다.');
  function characterUI() {
    const name = profile.character === 'damian' ? '데미안' : '클리프';
    set('flight-greeting', `${name}, 오늘은 어디까지 날아오를 수 있을까.`);
    set('character-help', `${name} 선택됨 · 성능과 강화는 동일`);
    const portrait = $('character-portrait');
    portrait.hidden = profile.character !== 'damian' || !damianeArt.naturalWidth;
    if (!portrait.hidden) { const brush = portrait.getContext('2d'); brush.clearRect(0,0,144,144); brush.drawImage(damianeArt,270,0,290,320,0,0,144,144); }
    for (const id of ['kliff', 'damian']) {
      $('character-' + id).setAttribute('aria-pressed', String(profile.character === id));
      $('character-' + id).classList.toggle('active', profile.character === id);
    }
  }
  for (const id of ['kliff', 'damian']) $('character-' + id).onclick = () => {
    profile.character = id;
    release(); characterUI(); save();
  };
  characterUI();
  function tone(frequency = 550, duration = .1) {
    if (!sound || !audio) return;
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * .65, audio.currentTime + duration);
    gain.gain.setValueAtTime(.045, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
    oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + duration);
  }
  function shop() {
    set('flight-best', number(profile.best)); set('flight-silver', number(profile.silver));
    for (const gear of M.GEAR) {
      const price = M.cost(profile, gear.id), button = $('buy-' + gear.id), level = profile.upgrades[gear.id];
      set('level-' + gear.id, '◆'.repeat(level) + '◇'.repeat(5 - level));
      button.textContent = price === null ? '최대 강화' : '◉ ' + number(price);
      button.disabled = price === null || profile.silver < price || !['ready', 'over'].includes(run.phase);
      button.setAttribute('aria-label', `${gear.name} 강화, ${level}/5단계${price === null ? ', 최대 강화' : ', 은화 ' + price}`);
    }
  }
  for (const gear of M.GEAR) {
    const article = document.createElement('article'); article.className = 'upgrade';
    article.innerHTML = `<span class="upgrade-icon" aria-hidden="true">${gear.icon}</span><div><h3>${gear.name}</h3><p>${gear.text}</p><div class="level" id="level-${gear.id}"></div></div><button id="buy-${gear.id}"></button>`;
    $('flight-upgrades').append(article);
    $('buy-' + gear.id).onclick = () => {
      if (!['ready', 'over'].includes(run.phase) || !M.buy(profile, gear.id)) return;
      const stored = save(); tone(730); if (run.phase === 'ready') run = M.create(profile, 17 + profile.runs * 73, tuning);
      shop(); hud();
      if (stored) set('flight-save-status', `${gear.name} ${profile.upgrades[gear.id]}단계 강화 완료 · 다음 비행에 적용됩니다.`);
    };
  }
  $('journey-stops').innerHTML = M.REGIONS.map((r, i) => `<span id="region-${i}">${r.short}<b>${number(r.at)}m</b></span>`).join('') + '<span>여정 완주<b>5,000m</b></span>';
  function release() { keys.clear(); fingers.clear(); diveFingers.clear(); charge = null; drag = null; $('flight-glide').classList.remove('active'); $('flight-dive').classList.remove('active'); }
  function reset() {
    release(); run = M.create(profile, 17 + profile.runs * 73, tuning); paused = false; accumulator = 0; last = 0;
    scene.reset(); lastCollected = 0; lastHit = 0;
    $('flight-result').hidden = true; $('flight-paused').hidden = true;
    $('flight-power-fill').style.width = '85%'; set('flight-power', '85%'); shop(); hud();
  }
  function start(angle = +$('flight-angle').value, power = .85) {
    if (!M.launch(run, angle, power)) return;
    release(); tone(340, .18); shop(); hud(); canvas.focus({ preventScroll: true });
  }
  function propel() { if (!paused && M.boost(run)) { tone(220, .2); scene.burst(run.x - 20, run.y, '#88e4d7', 12); hud(); } }
  function pause(value) {
    if (!['flying', 'sliding'].includes(run.phase)) return;
    paused = value; release(); last = 0; $('flight-paused').hidden = !value; hud();
    if (value) $('flight-resume').focus({ preventScroll: true });
    else canvas.focus({ preventScroll: true });
  }
  function complete() {
    if (!M.settle(profile, run)) return;
    release(); save(); shop();
    set('flight-result-label', run.reason === 'goal' ? 'PYWEL JOURNEY COMPLETE' : run.newBest ? 'A NEW PERSONAL BEST' : 'BACK TO THE CAMP');
    set('flight-result-distance', number(run.x));
    set('flight-result-detail', `${run.reason === 'goal' ? '파이웰의 하늘을 건넜습니다!' : run.newBest ? '새로운 최고 기록을 세웠어요.' : '조금 더 멀리, 다음 바람을 기다리며.'}\n${M.region(run.x).name} · 최고 고도 ${number(run.maxHeight)}m`);
    set('flight-reward', '+' + number(run.reward)); $('flight-result').hidden = false;
    tone(run.newBest ? 840 : 420, .3); $('flight-again').focus({ preventScroll: true });
  }
  function hud() {
    const flying = run.phase === 'flying', active = flying || run.phase === 'sliding';
    set('flight-telemetry', `고도 ${run.y.toFixed(1)}m · 수평 속도 ${run.vx.toFixed(1)}m/s · 수직 속도 ${run.vy.toFixed(1)}m/s (+: 상승 / −: 하강) · 중력 ${run.tuning.gravity}m/s²`);
    set('flight-distance', number(run.x)); set('flight-region', M.region(run.x).name);
    set('flight-altitude', '고도 ' + number(run.y) + 'm · 속도 ' + number(Math.hypot(run.vx, run.vy)) + 'm/s');
    set('flight-stamina-text', `${Math.ceil(run.stamina)} / ${run.maxStamina}`);
    $('flight-stamina-fill').style.width = (run.stamina / run.maxStamina * 100) + '%';
    $('flight-stamina-bar').setAttribute('aria-valuemax', run.maxStamina);
    $('flight-stamina-bar').setAttribute('aria-valuenow', Math.ceil(run.stamina));
    $('flight-stamina-bar').classList.toggle('low', run.stamina / run.maxStamina < .2);
    $('flight-ready').hidden = run.phase !== 'ready'; $('flight-launch').disabled = run.phase !== 'ready';
    $('flight-angle').disabled = run.phase !== 'ready'; $('flight-pause').disabled = !active || paused;
    $('flight-glide').disabled = !flying || paused || run.stamina <= 0;
    $('flight-dive').disabled = !flying || paused;
    $('flight-dive').classList.toggle('active', flying && !paused && diving());
    $('flight-boost').disabled = !flying || paused || run.stamina < 24 || run.cooldown > 0;
    $('flight-glide').classList.toggle('active', run.gliding && !paused);
    const text = paused ? '잠시 쉬는 중' : run.phase === 'ready' ? '도약을 준비하세요' : run.phase === 'over' ? '다음 모험을 준비하세요' :
      run.noticeTime > 0 ? run.notice : run.phase === 'sliding' ? '착지 중…' : diving() ? '급강하 · 기수를 내려 속도를 모으는 중' : run.stamina <= 0 ? '스태미너 소진 · 착지에 대비하세요' : run.stalled ? '속도 부족 · 손을 놓고 하강해 가속하세요' : run.gliding ? (run.vy > 0 ? '상승 중 · 속도를 높이로 바꾸는 중' : '기수 들기 · 누르고 있으면 상승으로 전환') : run.vy < 0 ? '활강 중 · ↑ 상승 / ↓ 급강하' : '상승 중 · 다음 하강을 기다리세요';
    set('flight-state', text);
    $('journey-progress').style.width = Math.min(100, Math.max(run.x, profile.best) / M.GOAL * 100) + '%';
    M.REGIONS.forEach((r, i) => $('region-' + i).classList.toggle('active', r.at <= Math.max(run.x, profile.best)));
  }
  function chargedPower(now) { return .35 + .65 * (.5 - Math.cos((now - charge.time) / 650 * Math.PI) * .5); }
  $('flight-launch').addEventListener('pointerdown', e => {
    if (run.phase !== 'ready' || charge) return;
    charge = { id: e.pointerId, time: performance.now() }; e.currentTarget.setPointerCapture(e.pointerId);
  });
  $('flight-launch').addEventListener('pointerup', e => {
    if (!charge || charge.id !== e.pointerId) return;
    const power = performance.now() - charge.time < 140 ? .85 : chargedPower(performance.now());
    charge = null; start(+$('flight-angle').value, power);
  });
  for (const event of ['pointercancel', 'lostpointercapture']) $('flight-launch').addEventListener(event, () => { charge = null; });
  $('flight-launch').onclick = e => { if (e.detail === 0) start(); };
  function diving() { return diveFingers.size > 0 || keys.has('ArrowDown') || keys.has('KeyS'); }
  for (const [id, held] of [['flight-glide', fingers], ['flight-dive', diveFingers]]) {
    $(id).addEventListener('pointerdown', e => {
      if (paused || run.phase !== 'flying' || e.currentTarget.disabled) return;
      held.add(e.pointerId); e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) $(id).addEventListener(event, e => held.delete(e.pointerId));
  }
  $('flight-boost').onclick = propel; $('flight-pause').onclick = () => pause(true); $('flight-resume').onclick = () => pause(false);
  $('flight-again').onclick = () => { reset(); $('flight-launch').focus({ preventScroll: true }); };
  $('flight-camp').onclick = () => {
    document.querySelector('.camp').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    const next = document.querySelector('.upgrade button:not(:disabled)');
    if (next) next.focus({ preventScroll: true });
  };
  $('flight-angle').oninput = () => set('flight-angle-value', $('flight-angle').value + '°');
  canvas.addEventListener('pointerdown', e => {
    if (run.phase !== 'ready' || drag) return;
    drag = { id: e.pointerId, x: e.offsetX, y: e.offsetY, endX: e.offsetX, endY: e.offsetY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const box = canvas.getBoundingClientRect(); drag.endX = e.clientX - box.left; drag.endY = e.clientY - box.top;
  });
  canvas.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = drag.endX - drag.x, dy = drag.y - drag.endY; drag = null;
    if (dx < 10) return;
    const angle = clamp(Math.atan2(dy, dx) * 180 / Math.PI, 15, 75), power = clamp(Math.hypot(dx, dy) / 140, .2, 1);
    $('flight-angle').value = Math.round(angle); $('flight-angle').oninput(); start(angle, power);
  });
  for (const event of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(event, () => { drag = null; });
  window.addEventListener('keydown', e => {
    if (e.target.closest('.flight-tuning') || e.target.matches('input,textarea,select') || (e.code === 'Space' && e.target.closest('.character-buttons'))) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight', 'Escape'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape' && !e.repeat) { pause(!paused); return; }
    if (paused) return;
    if (e.code === 'Space' && run.phase === 'ready') { if (!e.repeat) start(); return; }
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) propel();
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); last = 0; });
  $('flight-sound').onclick = () => {
    sound = !sound;
    if (sound) {
      try { const Audio = window.AudioContext || window.webkitAudioContext; audio ||= new Audio(); audio.resume().catch(() => {}); }
      catch { sound = false; }
    }
    $('flight-sound').setAttribute('aria-pressed', sound); $('flight-sound').setAttribute('aria-label', sound ? '효과음 끄기' : '효과음 켜기'); tone();
  };
  function frame(now) {
    const dt = last ? Math.min((now-last)/1000,.05) : 0; last=now;
    if (!paused && !document.hidden) {
      accumulator += dt;
      while(accumulator>=1/120){M.step(run,1/120,{glide:fingers.size>0||keys.has('Space')||keys.has('ArrowUp')||keys.has('KeyW'),dive:diving()});accumulator-=1/120;}
      if(run.collected>lastCollected){scene.burst(run.x,run.y,'#e6d793',9);tone(780);lastCollected=run.collected;}
      if(run.hit>lastHit){scene.burst(run.x,run.y,'#c4b59a',12);tone(130,.18);}lastHit=run.hit;
      if(run.phase==='over') complete();
    }
    if(charge){const p=chargedPower(now);set('flight-power',Math.round(p*100)+'%');$('flight-power-fill').style.width=p*100+'%';}
    scene.draw(now, paused ? 0 : dt, run, drag, profile.character, diving(), +$('flight-angle').value);
    hud();requestAnimationFrame(frame);
  }
  reset(); scene.resize(); requestAnimationFrame(frame);
})();
