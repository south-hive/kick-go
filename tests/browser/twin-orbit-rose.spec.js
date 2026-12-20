const { test, expect } = require('@playwright/test');

test('장미 신사가 인사하고 시연 중계와 결과를 전달한다', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/twin-orbit/');
  await expect(page.locator('#roseIntro')).toContainText('장미 신사');
  await expect.poll(() => page.locator('#pilot').evaluate(el => el.naturalWidth)).toBe(800);
  expect(await page.locator('#pilot').evaluate(el=>el.currentSrc)).toMatch(/rose-wave.png/);
  await page.click('#watch');
  await page.click('#demo');
  await expect(page.locator('#roseLive')).toContainText('두 줄');
  await expect(page.locator('#roseLive')).toContainText('첫 공격');
  await page.click('#defend');
  await expect(page.locator('#roseLive')).toContainText('막아냈군요');
  await expect(page.locator('.roseResult')).toContainText('시연 완료');
  await expect(page.locator('.roseResult')).toContainText('막았습니다');
  await page.click('#back');
  await expect(page.locator('#roseIntro')).toBeVisible();
});

test('장미 신사 음성은 기기의 한국어 음성으로만 선택 재생한다', async ({page}) => {
  await page.addInitScript(() => {
    window.lines = [];
    window.SpeechSynthesisUtterance = class { constructor(text){this.text=text} };
    const speaker=new EventTarget();
    speaker.getVoices=()=>[{lang:'ko-KR',localService:false},{lang:'ko-KR',localService:true}];
    speaker.speak=u=>window.lines.push([u.text,u.voice.localService]);
    speaker.cancel=()=>{};
    Object.defineProperty(window,'speechSynthesis',{value:speaker});
  });
  await page.goto('/twin-orbit/');
  await expect(page.locator('#roseVoice')).toHaveAttribute('aria-pressed','false');
  expect(await page.evaluate(()=>window.lines)).toEqual([]);
  await page.click('#roseVoice');
  await page.click('#local');
  await expect(page.locator('#roseLive')).toContainText('공방전 시작');
  for (let i=0;i<25 && !await page.locator('#rematch').count();i++) {
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(60);
  }
  await expect(page.locator('.roseResult')).toBeVisible();
  const lines=await page.evaluate(()=>window.lines);
  expect(lines.every(([,local])=>local)).toBeTruthy();
  const summary=lines.at(-1)[0];
  expect(summary).toContain(await page.locator('#content h2').textContent());
  const totals=await page.locator('#content table tr:last-child td').allTextContents();
  expect(summary).toContain('1P '+totals[1]+'점');
  expect(summary).toContain('2P '+totals[2]+'점');
  await page.click('#back');
  await page.click('#roseVoice');
  await expect(page.locator('#roseVoice')).toHaveAttribute('aria-pressed','false');
  await page.click('#start');
  expect(await page.evaluate(()=>window.lines)).toEqual(lines);
});

test('중계는 작은 화면에서도 두 판과 조작 버튼을 가리지 않는다', async ({page}) => {
  await page.goto('/twin-orbit/');
  await page.click('#start');
  for (const [width,height] of [[320,568],[360,640],[844,390],[800,600],[1280,800]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.evaluate(()=>{
      const band=document.querySelector('#roseLive').getBoundingClientRect();
      const arena=document.querySelector('.arena').getBoundingClientRect();
      const touch=document.querySelector('#touch').getBoundingClientRect();
      return band.bottom<=arena.top && touch.bottom<=innerHeight+1 && document.documentElement.scrollHeight<=innerHeight+1;
    })).toBe(true);
  }
  await expect(page.locator('#roseLive')).toContainText('무대',{timeout:10000});
});

test('눈꽃 광장에서 장미 신사가 두 판을 가리지 않고 춤춘다',async ({page})=>{
  await page.goto('/twin-orbit/?stage=snow');
  await page.click('#start');
  const actor=page.locator('#roseActor');
  await expect(actor).toHaveAttribute('data-style','folk');
  const pose=()=>actor.evaluate(el=>el.style.backgroundPosition);
  const first=await pose();
  await expect.poll(pose).not.toEqual(first);
  for(const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[800,600]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.evaluate(()=>{
      const a=document.querySelector('#roseActor').getBoundingClientRect();
      const safe=[...document.querySelectorAll('.board,.info>div,#touch')].every(el=>{
        const b=el.getBoundingClientRect();
        return !b.height||a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom;
      });
      return safe && a.height>20 && a.bottom<=innerHeight;
    })).toBe(true);
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(pose).toBe('0% 14.2857%');
  await page.click('#stageName');
  await expect(actor).toHaveAttribute('data-style','air');
});

test('공연과 영상 모드에서 재생, 일시정지, 영상 변경과 기본 무대 복귀',async ({page})=>{
  await page.route('https://www.youtube.com/iframe_api', r=>r.fulfill({
    contentType:'text/javascript',body:`window.log=[];
      window.YT={Player:class{
        constructor(el,opt){
          log.push(opt.videoId);
          this.el=document.createElement('iframe');
          el.replaceWith(this.el);
          setTimeout(()=>opt.events.onReady(),10);
        }
        playVideo(){log.push('play')} pauseVideo(){log.push('pause')}
        setVolume(){} mute(){} unMute(){}
        getCurrentTime(){return performance.now()/1000}
        destroy(){log.push('stop');this.el.remove()}
      }};
      window.onYouTubeIframeAPIReady()`}));
  const last=()=>page.evaluate(()=>window.log?.at(-1));
  await page.goto('/twin-orbit/');
  await page.click('#settings');
  await page.click('.concert summary');
  await page.selectOption('#roseMode','video');
  await page.keyboard.press('Escape');
  await page.click('#start');
  await expect.poll(last).toBe('play');
  expect(await page.evaluate(()=>window.log[0])).toBe('pe-rk1ekb4w');
  await expect(page.locator('#roseActor')).toHaveAttribute('data-style','air');
  await page.click('#settings');
  await expect.poll(last).toBe('pause');
  await page.click('.concert summary');
  await page.selectOption('#roseClip','other');
  await page.fill('#roseUrl','https://youtu.be/blkJjO2QoIs');
  await page.locator('#roseUrl').blur();
  await page.keyboard.press('Escape');
  await expect.poll(last).toBe('play');
  expect(await page.evaluate(()=>window.log)).toContain('blkJjO2QoIs');
  await expect(page.locator('#roseActor')).toHaveAttribute('data-style','air');
  for (const [width,height] of [[1280,800],[390,844],[360,640],[844,390]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.evaluate(()=>{
      const a=document.querySelector('.arena').getBoundingClientRect();
      const b=document.querySelector('#roseScreen iframe').getBoundingClientRect();
      return (a.right<=b.left || a.top>=b.bottom) && b.width>=200 && b.height>=200 &&
        a.left>=0 && b.right<=innerWidth+1 && document.querySelector('#touch').getBoundingClientRect().bottom<=innerHeight+1;
    })).toBe(true);
  }
  await page.click('#stageName');
  await expect.poll(last).toBe('stop');
  await expect(page.locator('#roseScreen')).toBeHidden();
});

test('장미 신사 공연은 영상 시각을 따라 후렴과 자유 춤을 오간다',async ({page})=>{
  await page.route('https://www.youtube.com/iframe_api',r=>r.fulfill({
    contentType:'text/javascript',body:`window.YT={Player:class {
      constructor(name,opt){
        this.events=opt.events; this.state=-1; window.when=0; window.clip=opt.videoId;
        document.getElementById(name).replaceWith(document.createElement('iframe'));
        setTimeout(()=>this.events.onReady(),5)
      }
      setVolume(v){window.volume=v}getVolume(){return window.volume}
      getCurrentTime(){return window.when}seekTo(t){window.when=t}unMute(){}
      getPlayerState(){return this.state}
      pauseVideo(){this.state=2;this.events.onStateChange({data:2})}
      playVideo(){this.state=1;this.events.onStateChange({data:1})}
    }};window.onYouTubeIframeAPIReady()`}));
  await page.goto('/twin-orbit/');
  await page.click('.soloLink');
  const actor=page.locator('#solo');
  await page.click('#play');
  expect(await page.evaluate(()=>[window.clip,window.volume])).toEqual(['blkJjO2QoIs',70]);
  await expect(actor).toHaveAttribute('data-part','free');
  const pixel=()=>actor.evaluate(el=>el.toDataURL());
  const initial=await pixel();
  await page.click('#hook');
  await expect(actor).toHaveAttribute('data-part','hook');
  expect((await pixel())===initial).toBe(false);
  await page.click('#play');
  await expect(page.locator('#status')).toHaveText('일시정지');
  await page.click('#play');
  for (const [seconds,part] of [[90,'free'],[103.5,'hook'],[132,'free'],[150.4,'hook'],[172,'free']]) {
    await page.evaluate(t=>{window.when=t},seconds);
    await expect(actor).toHaveAttribute('data-part',part);
  }
  await page.click('#reset');
  await expect(actor).toHaveAttribute('data-part','free');
  for (const [width,height] of [[390,844],[1280,800],[844,390]]) {
    await page.setViewportSize({width,height});
    const size=await actor.boundingBox();
    expect(size.height).toBeGreaterThan(height*.45);
    expect(size.y+size.height).toBeLessThanOrEqual(height+1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('기기 영상은 전체 배경에 표시되며 일시정지와 함께 멈춘다',async ({page})=>{
  await page.goto('/twin-orbit/?stage=coast');
  await page.click('#settings');
  await page.click('.concert summary');
  await page.selectOption('#roseMode','video');
  await page.selectOption('#roseClip','file');
  const bytes=await page.evaluate(async()=>{
    const c=document.createElement('canvas');
    const ctx=c.getContext('2d');
    const stream=c.captureStream(15);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm'});
    const data=new Promise(resolve=>recorder.ondataavailable=event=>resolve(event.data));
    recorder.start();
    for(let i=0;i<8;i++){
      ctx.fillRect(0,0,i*12,90);
      await new Promise(r=>setTimeout(r,80));
    }
    recorder.stop();
    return [...new Uint8Array(await (await data).arrayBuffer())];
  });
  await page.setInputFiles('#roseFile',{name:'stage.webm',mimeType:'video/webm',buffer:Buffer.from(bytes)});
  await page.keyboard.press('Escape');
  await page.click('#start');
  await expect(page.locator('#stageName')).toContainText('Lovesick');
  await page.click('#stageName');
  const video=page.locator('#roseBackdrop');
  await expect(video).toBeVisible();
  await expect.poll(()=>video.evaluate(el=>el.currentTime)).toBeGreaterThan(.01);
  await expect(page.locator('#roseScreen')).toBeHidden();
  await page.click('#pause');
  expect(await video.evaluate(el=>el.paused)).toBe(true);
  await page.click('#back');
  await expect(video).toHaveCount(0);
});

test('일반 대전과 재대전은 Lovesick으로 열고, 곡이 끝나면 여섯 곡을 한 번씩 재생한다',async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.addInitScript(()=>localStorage.setItem('orbit.theme',JSON.stringify({music:'night'})));
  const external=[];
  page.on('request',req=>{ if (req.url().includes('youtube')) external.push(req.url()) });
  const testAudio=require('node:path').resolve(__dirname,'../../web/twin-orbit/audio/tracks/coast.mp3');
  await page.goto('/');
  await expect(page.locator('#choose-orbit img')).toHaveAttribute('alt',/장미 신사/);
  await page.click('.rose-feature');
  await page.setInputFiles('#openingFile',testAudio);
  const status=page.locator('#openingStatus');
  await expect(status).toContainText('저장됨');
  await page.reload();
  await expect(status).toHaveAttribute('title','coast.mp3');
  await page.click('#start');
  const audio=page.locator('#roseAudio');
  await expect(page.locator('#stageName')).toContainText('Lovesick');
  await expect(page.locator('#roseScreen')).toBeHidden();
  await expect(page.locator('video,iframe')).toHaveCount(0);
  const time=()=>audio.evaluate(el=>el.currentTime);
  await expect.poll(time).toBeGreaterThan(0);
  expect(await audio.evaluate(el=>el.muted)).toBe(false);
  await page.click('#pause');
  expect(await audio.evaluate(el=>el.paused)).toBe(true);
  const at=await time();
  await page.click('#resume');
  await expect.poll(time).toBeGreaterThan(at);
  await audio.evaluate(el=>{el.currentTime=50});
  await expect(page.locator('#roseActor')).toHaveAttribute('data-part','hook');
  await expect.poll(()=>page.evaluate(()=>{
    const box=id=>document.querySelector(id).getBoundingClientRect();
    const a=box('#roseActor'),left=box('#p0 .board'),right=box('#p1 .board');
    return a.height>180&&a.left>left.right&&a.right<right.left&&a.bottom<=Math.min(left.bottom,right.bottom);
  })).toBe(true);
  await audio.evaluate(el=>{el.currentTime=el.duration-.3});
  await expect(audio).toHaveCount(0);
  await expect(page.locator('#roseScreen')).toBeHidden();
  const list=[];
  for(let i=0;i<6;i++){
    if(i)await page.click('#stageName');
    list.push(await page.locator('#stageName').textContent());
  }
  expect(new Set(list).size).toBe(6);
  expect(list.join('')).not.toContain('Lovesick');
  await page.click('#pause');
  await page.click('#restart');
  await expect(page.locator('#stageName')).toContainText('Lovesick');
  await expect.poll(time).toBeGreaterThan(0);
  expect(await time()).toBeLessThan(5);
  await page.click('#stageName');
  await expect(audio).toHaveCount(0);
  await page.click('#pause');
  await page.click('#back');
  await page.click('#openingRemove');
  await expect(status).toContainText('기본 음악');
  await page.reload();
  await page.click('#start');
  await expect(page.locator('#stageName')).not.toContainText('Lovesick');
  expect(external).toEqual([]);
});

test('재생 불가 음원이나 저장소 제한은 게임을 막지 않는다',async ({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,'indexedDB',{value:undefined}));
  await page.goto('/twin-orbit/');
  await page.setInputFiles('#openingFile',{name:'bad.mp3',mimeType:'audio/mpeg',buffer:Buffer.from('bad')});
  await expect(page.locator('#openingStatus')).toContainText('재생할 수 없어요');
  await page.setInputFiles('#openingFile',require('node:path').resolve(__dirname,'../../web/twin-orbit/audio/tracks/night.mp3'));
  await expect(page.locator('#openingStatus')).toContainText('이 탭에서만');
  await page.click('#start');
  await expect.poll(()=>page.locator('#roseAudio').evaluate(el=>el.currentTime)).toBeGreaterThan(0);
  await expect(page.locator('#roseScreen')).toBeHidden();
});

test('장미 신사는 내장곡 악보의 박자에 맞춰 춤춘다', async ({page})=>{
  await page.goto('/twin-orbit/?stage=coast');
  await page.click('#start');
  await expect(page.locator('#roseActor')).toHaveAttribute('data-part','free');
  await expect(page.locator('#roseScreen')).toBeHidden();
  expect(await page.evaluate(async()=>{
    const {bandFrame}=await import('/twin-orbit/view/dance.js');
    return [['happy',.8],['tide',.64],['meteor',.476],['coast',60/128],
      ['snow',60/128],['night',38.4+60/174]].map(([id,at])=>bandFrame(id,at+.001).frame);
  })).toEqual([8,8,8,8,8,8]);
});
