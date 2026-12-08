(() => {
  'use strict';
  const { schools, roster, stages, keys, rules } = SchoolData;
  const { Match, neutral } = SchoolCombat;
  const $ = id => document.getElementById(id);
  const dialog = $('dialog');
  const viewNames = ['home','setup','roster','battle'];
  const modeNames = { cpu: 'CPU 대전', local: '로컬 2인', training: '훈련' };
  const sideColors = ['#ffcf42','#ff7790'];
  const positions = { jiho: '50% 25%', dohyeon: '55% 20%', minjun: '52% 32%', serin: '50% 27%' };
  const defaultFighters = ['CH-02','CH-05'];
  const fighterOrder = Object.values(roster).sort((a,b)=>a.school.localeCompare(b.school)).map(c=>c.id);
  const arenaOrder = Object.keys(stages);
  const staticMenus = window.matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'school-rivals.profile';
  const tickMs = 1000 / rules.frames;
  const pressed = new Set();
  const latched = new Set();
  const lastPadPause = [false,false];
  const state = { view: 'home', activeSlot: 0, mode: 'cpu', fighters: [...defaultFighters], stage: 'ST-01',
    setupStep: 'fighters', wins: rules.wins, time: rules.time, difficulty: 1, movesIndex: 0, suspended: false };
  let match = null, scene = null, sound = null, lastTime = 0, accumulator = 0, lastAnnouncement = '';
  let motionMessage, toastTimer, inputCapture, dialogMode, dialogCharacter;
  let lastMusicStep = -1, padCaptureArmed = false;
  let preview, previewMatch, previewFocus = true, manualPreviewAngle=false;
  let previewMove = null, previewAccumulator = 0;
  let selectionScene, selectionMatch, selectionDraw=0;

  const defaults = () => ({
    schema: 1, volume: .55, music: true, effects: .75, scale: 1, contrast: false, played: 0,
    keyboard: [0,1].map(i => Object.fromEntries(keys.map(key => [key.id,key.codes[i]]))),
    pads: [0,1].map(() => Object.fromEntries(keys.map(key => [key.id,key.pad])))
  });
  function checkProfile(text) {
    const d = defaults();
    try {
      const x = JSON.parse(text);
      if (!x || x.schema !== 1) return null;
      const safe = (value, initial, lo, hi) => Number.isFinite(value) ? Math.min(hi,Math.max(lo,value)) : initial;
      for (const k of ['music','contrast']) if (typeof x[k] === 'boolean') d[k] = x[k];
      for (const [k,lo,hi] of [['volume',0,1],['effects',0,1],['scale',.9,1.3],['played',0,1e8]]) d[k] = safe(x[k],d[k],lo,hi);
      for (const i of [0,1]) for (const key of keys) {
        const code = x.keyboard?.[i]?.[key.id];
        const pad = x.pads?.[i]?.[key.id];
        if (typeof code === 'string' && /^[A-Za-z0-9]{1,26}$/.test(code) && code !== 'Tab') d.keyboard[i][key.id] = code;
        if (Number.isInteger(pad) && pad >= 0 && pad < 32) d.pads[i][key.id] = pad;
      }
      if (new Set(d.keyboard.flatMap(Object.values)).size !== keys.length*2) d.keyboard = defaults().keyboard;
      return d;
    } catch { return null; }
  }
  function loadProfile() {
    try {
      return checkProfile(localStorage.getItem(storageKey)) ||
        checkProfile(localStorage.getItem(storageKey+'.backup')) || defaults();
    } catch { return defaults(); }
  }
  let profile = loadProfile();
  function persist() {
    try {
      const previous = localStorage.getItem(storageKey);
      if (checkProfile(previous)) localStorage.setItem(storageKey+'.backup',previous);
      localStorage.setItem(storageKey,JSON.stringify(profile));
    } catch {
      notify('현재 브라우저에서는 설정을 이 세션에만 적용합니다.');
    }
  }
  function applyProfile() {
    document.documentElement.style.setProperty('--ui-scale',profile.scale);
    document.documentElement.classList.toggle('high-contrast',profile.contrast);
    if (sound) sound.gain.gain.value = profile.volume*.18;
    if (match) updateHints();
  }
  function picture(character) {
    return '<img src="assets/'+(character.appearance||character.portrait)+'.jpg" alt="" style="--pos:'+positions[character.portrait]+'">';
  }
  const crest = school => '<span class="crest" style="--school:'+school.color+'" aria-hidden="true">'+school.mark+'</span>';
  const keyNames = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', Space: 'Space' };
  const nameKey = c => keyNames[c] || c.replace(/^Key|^Digit|^Numpad/, '');
  const padNames = ['A','B','X','Y','LB','RB','LT','RT','Back','Start','L3','R3','↑','↓','←','→','Home'];
  const namePad = n => padNames[n] || '버튼 '+n;
  const option = (v, label, current) => '<option value="'+v+'"'+(v===current?' selected':'')+'>'+label+'</option>';
  const levelName = { H: '상단', M: '중단', L: '하단', T: '잡기' };
  const signed = n => n > 0 ? '+'+n : String(n);
  const modeText = () => modeNames[state.mode];
  const playerLabel = i => i===0?'1P':state.mode==='cpu'?'CPU':state.mode==='training'?'더미':'2P';
  function clearInput() {
    pressed.clear();
    latched.clear();
  }

  function switchView(name) {
    document.activeElement?.blur();
    state.view = name;
    for (const id of viewNames) $(id).hidden = id !== name;
    for (const node of document.querySelectorAll('[data-nav]')) {
      const active = node.dataset.nav === (name === 'roster' ? 'roster' : 'home');
      node.classList.toggle('active',active);
      node.setAttribute('aria-current',active ? 'page' : 'false');
    }
    if (name === 'roster') renderRoster();
    if (name === 'setup') renderSetup();
    if (name !== 'battle') match = null;
    window.scrollTo(0,0);
  }
  function changeView(name) {
    if (state.view === 'battle' && match?.phase !== 'match-end') openDialog('leave',name);
    else switchView(name);
  }
  const currentPick = () => state.fighters[state.activeSlot];
  const stageArt = id => id==='ST-02'?'roof.png':'gym.png';
  const pickSelector = id => '[data-pick="'+id+'"]';
  const stageSelector = id => '[data-stage="'+id+'"]';

  function fighterSelect() {
    const slots = state.fighters.map((id,i) => {
      const c=roster[id], school=schools[c.school], active=i===state.activeSlot;
      return '<button type="button" class="versus-slot'+(i?' right':'')+'" data-slot="'+i+'" aria-pressed="'+active+'" style="--side:'+sideColors[i]+'" aria-label="'+playerLabel(i)+' '+c.name+' 변경">'
        +'<span class="versus-side">'+playerLabel(i)+'</span><span class="versus-edit">'+(active?'선택 중':'변경')+'</span>'
        +'<span class="versus-name"><span class="versus-school">'+school.name+' <span>·</span> '+c.style+'</span><strong>'+c.name+'</strong></span></button>';
    });
    const tiles = fighterOrder.map(id=>{
      const c=roster[id], school=schools[c.school];
      const owners=state.fighters.map((selected,i)=>selected===id?'<span style="--side:'+sideColors[i]+'">'+playerLabel(i)+'</span>':'').join('');
      const portrait=c.appearance?picture(c):'<img src="assets/'+c.portrait+'-head.jpg" alt="" style="--pos:50% 39%">';
      return '<button type="button" class="pick" data-pick="'+id+'" aria-pressed="'+(currentPick()===id)+'" style="--school:'+school.color+'">'
        +portrait+'<span class="pick-owners">'+owners+'</span><span class="pick-name"><strong>'+c.name+'</strong><small>'+school.name+'</small></span></button>';
    }).join('');
    return '<div class="versus-stage" style="--select-color:'+sideColors[state.activeSlot]+'">'
      +'<div id="selection-render" class="selection-render"></div><span class="versus-mark" aria-hidden="true">VS</span>'+slots.join('')+'</div>'
      +'<div class="selection-dock" style="--select-color:'+sideColors[state.activeSlot]+'"><div class="fighter-strip" role="group" aria-label="파이터 목록">'+tiles+'</div>'
      +'<button type="button" class="quiet swap-fighters" data-action="swap" aria-label="좌우 교체">⇄ <span>좌우 교체</span></button></div>';
  }
  function arenaSelect() {
    const stage=stages[state.stage], training=state.mode==='training';
    const cards=arenaOrder.map(id=>{
      const arena=stages[id];
      return '<button type="button" class="arena-option" data-stage="'+id+'" aria-pressed="'+(state.stage===id)+'" style="--arena-color:'+arena.color+'">'
        +'<img alt="" src="assets/'+stageArt(id)+'"><strong>'+arena.name+'</strong></button>';
    }).join('');
    const players=state.fighters.map((id,i)=>'<div class="arena-player" style="--side:'+sideColors[i]+'">'
      +picture(roster[id])+'<span><small>'+playerLabel(i)+'</small><strong>'+roster[id].name+'</strong></span></div>').join('');
    const ruleFields=training ? '<p class="arena-rule-note">시간 제한 없음</p>' : '<div class="rule-grid">'
      +'<label>승리 조건<select id="round-wins">'+option(3,'3선승',state.wins)+option(2,'2선승',state.wins)+'</select></label>'
      +'<label>라운드 시간<select id="round-time">'+option(60,'60초',state.time)+option(30,'30초',state.time)+option(0,'무제한',state.time)+'</select></label>'
      +(state.mode==='cpu'?'<label>CPU 난이도<select id="difficulty">'+option(0,'초급',state.difficulty)+option(1,'중급',state.difficulty)+option(2,'상급',state.difficulty)+'</select></label>':'')+'</div>';
    return '<div class="arena-layout"><figure class="arena-feature" style="--arena-color:'+stage.color+'">'
      +'<img alt="" src="assets/'+stageArt(stage.id)+'"><figcaption><span>'+schools[stage.school].name+'</span><strong>'+stage.name+'</strong><small>'+stage.subtitle+'</small></figcaption></figure>'
      +'<aside class="arena-summary" aria-labelledby="arena-summary-title"><h2 id="arena-summary-title">대전 설정</h2>'+players+ruleFields+'</aside></div>'
      +'<div class="arena-options" role="group" aria-label="경기장 목록">'+cards+'</div>';
  }
  function renderSetup(focus) {
    const section=$('setup'), arena=state.setupStep==='arena';
    const back=arena?'파이터 선택':'메뉴';
    const confirm=arena?(state.mode==='training'?'훈련 시작':'대전 시작'):state.activeSlot===0?'1P 확정':'경기장 선택';
    section.dataset.step=state.setupStep;
    section.innerHTML='<header class="select-header"><div><p class="eyebrow"><span></span>'+modeText()+'</p>'
      +'<h1>'+ (arena?'경기장 선택':'파이터 선택') +'</h1></div>'
      +'<ol class="select-steps" aria-label="대전 준비"><li'+(!arena?' aria-current="step"':'')+'>파이터</li><li'+(arena?' aria-current="step"':'')+'>경기장</li></ol></header>'
      +(arena?arenaSelect():fighterSelect())
      +'<footer class="select-footer"><button type="button" class="quiet" data-action="setup-back">← '+back+'</button>'
      +'<div class="select-hints"><span><kbd>←</kbd> <kbd>→</kbd> 선택</span><span><kbd>Enter</kbd> 확정</span><span><kbd>Esc</kbd> 뒤로</span></div>'
      +'<button type="button" class="primary" data-action="'+(arena?'start':'setup-next')+'">'+confirm+' <span aria-hidden="true">→</span></button></footer>';
    if(!arena)mountSelection();
    section.querySelector(focus||(arena?stageSelector(state.stage):pickSelector(currentPick())))?.focus({preventScroll:true});
  }
  function mountSelection() {
    const host=$('selection-render');
    try {
      if(!selectionScene)selectionScene=new SchoolScene(document.createElement('canvas'));
      host.append(selectionScene.canvas);
      selectionScene.canvas.setAttribute('aria-label','선택한 두 파이터의 3D 모델');
      if(!selectionMatch||selectionMatch.config.fighters.some((id,i)=>id!==state.fighters[i])) {
        selectionMatch=new Match({fighters:state.fighters,mode:'training',stage:'ST-01',time:0});
      }
      drawSelection(performance.now());
    } catch(error) {
      console.warn('Fighter select preview unavailable',error);
      host.replaceChildren(...state.fighters.map(id=>{
        const img=document.createElement('img'), c=roster[id];
        img.src='assets/'+(c.appearance||c.portrait)+'-reference.jpg';
        img.alt=c.name;
        return img;
      }));
    }
  }
  function drawSelection(now) {
    const canvas=selectionScene?.canvas;
    if(!canvas?.isConnected)return;
    selectionDraw=now;
    const spread=Math.max(.61,canvas.clientWidth/Math.max(1,canvas.clientHeight)*.59);
    selectionMatch.clock=staticMenus.matches?0:Math.floor(now/tickMs);
    selectionMatch.fighters.forEach((fighter,i)=>{
      fighter.x=(i?1:-1)*spread;
      fighter.facing=[i?-.39:.39,.921];
    });
    selectionScene.render(selectionMatch,{inspection:'selection',performing:true,advance:false});
  }
  function chooseFighter(id) {
    state.fighters[state.activeSlot]=id;
    renderSetup(pickSelector(id));
  }
  function chooseArena(id) {
    state.stage=id;
    renderSetup(stageSelector(id));
  }
  function advanceSetup() {
    if(state.setupStep==='arena')return startMatch();
    if(state.activeSlot===0)state.activeSlot=1;
    else state.setupStep='arena';
    renderSetup();
  }
  function backSetup() {
    if(state.setupStep==='fighters')return switchView('home');
    state.setupStep='fighters';
    renderSetup();
  }
  function renderRoster() {
    $('roster').innerHTML = '<div class="page-head"><div><p class="eyebrow"><span></span>서강고 × 태강고</p><h1>파이터</h1></div></div>'
      +'<div class="roster-grid">'+Object.values(roster).sort((a,b)=>a.school.localeCompare(b.school)).map(c => {
        const school = schools[c.school];
        return '<figure class="roster-card"><div>'+picture(c)+crest(school)+'</div><figcaption>'
          +'<h2>'+c.name+'</h2><small>'+school.name+' · '+c.role+' · '+c.style+'</small><p>'+c.bio+'</p>'
          +'<button type="button" class="quiet" data-character="'+c.id+'">3D 미리보기 · 기술표</button></figcaption></figure>';
      }).join('')+'</div>';
  }
  function notify(message) {
    const node = $('toast');
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=>{ node.hidden = true; },2700);
  }

  function initAudio() {
    if (!sound && globalThis.AudioContext) {
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = profile.volume*.18;
      gain.connect(context.destination);
      sound = { context, gain };
    }
    if (sound?.context.state === 'suspended') sound.context.resume().catch(()=>{});
  }
  function tone(from,to,seconds,type,amplitude,delay=0) {
    if (!sound || sound.context.state !== 'running' || !profile.volume) return;
    const {context,gain} = sound;
    const t = context.currentTime + delay;
    const node = context.createOscillator();
    const env = context.createGain();
    node.type = type; node.frequency.setValueAtTime(from,t); node.frequency.exponentialRampToValueAtTime(to,t+seconds);
    env.gain.setValueAtTime(.001,t); env.gain.linearRampToValueAtTime(amplitude,t+.008);
    env.gain.exponentialRampToValueAtTime(.001,t+seconds);
    node.connect(env); env.connect(gain); node.start(t); node.stop(t+seconds+.02);
  }
  function sfx(event) {
    const beats = {
      hit: [138,36,.12,'triangle',.80], wall: [125,25,.22,'triangle',.85], guard: [530,175,.095,'triangle',.45],
      drive: [155,315,.32,'sawtooth',.24], throw: [105,52,.19,'square',.34], tech: [710,240,.14,'triangle',.45],
      fight: [310,590,.26,'triangle',.39], 'round-end': [449,110,.42,'triangle',.42]
    };
    if (beats[event.type]) tone(...beats[event.type]);
    if (event.strong) tone(74,30,.14,'sine',.72);
  }
  function music() {
    const step = Math.floor(match.clock/15);
    if (!profile.music || step === lastMusicStep || match.phase !== 'fight') return;
    lastMusicStep = step;
    const notes = stages[match.config.stage].music;
    if (step%2 === 0) tone(notes[Math.floor(step/8)%notes.length],notes[Math.floor(step/8)%notes.length]*.98,.24,'triangle',.15);
    if (step%4 === 0) tone(110,39,.16,'sine',.16);
    if (step%4 === 2) tone(345,195,.066,'triangle',.06);
  }
  function startMatch() {
    closeDialog();
    initAudio();
    clearInput();
    const training = state.mode === 'training';
    match = new Match({ fighters: state.fighters, stage: state.stage, mode: state.mode, wins: state.wins,
      time: training ? 0 : state.time, difficulty: state.difficulty });
    try { scene ||= new SchoolScene($('world'),$('effects')); }
    catch (error) {
      console.error(error);
      notify('3D 렌더러를 시작할 수 없습니다. 브라우저에서 그래픽 가속을 확인하세요.');
      match = null;
      return;
    }
    scene.camera = [0,2.22,5.74]; scene.target = [0,.99,0];
    scene.particles = []; scene.flashes = []; scene.shake = 0;
    lastMusicStep = -1; lastAnnouncement = ''; accumulator = 0; motionMessage = null;
    $('round-banner').replaceChildren();
    $('hit-message').textContent = '';
    $('debug').textContent = '';
    $('training-options').hidden = $('debug').hidden = !training;
    state.suspended = false;
    $('battle-stage').textContent = stages[state.stage].name + ' · ' + modeText();
    $('battle-scene').dataset.stage = state.stage;
    switchView('battle');
    mountHud();
    updateHints();
    renderHud();
  }
  function mountHud() {
    const panel = i => {
      const c = match.fighters[i].model;
      return '<div class="hud-player '+(i?'right':'')+'" style="--side:'+sideColors[i]+'">'
        +'<div class="hud-label">'+picture(c)+'<span class="hud-seat">'+playerLabel(i)+'</span><strong>'+c.name+'</strong><small>'+schools[c.school].name+'</small></div>'
        +'<div class="health" id="health-'+i+'"><i></i><b></b></div><div class="pips" id="pips-'+i+'"></div></div>';
    };
    const bar = i => '<div class="drive '+(i?'right':'')+'" id="drive-'+i+'" style="--side:'+sideColors[i]+'"><span></span><div><i></i></div></div>';
    $('hud').innerHTML = '<div class="hud-top">'+panel(0)+'<div class="clock"><b id="seconds"></b><small id="round-count"></small></div>'
      +panel(1)+'</div><div class="hud-bottom">'+bar(0)+bar(1)+'</div>';
    if (match.config.mode !== 'training') for (let i=0;i<2;i++) {
      $('pips-'+i).innerHTML = '<i></i>'.repeat(match.config.wins);
    }
  }
  function renderHud() {
    for (const f of match.fighters) {
      const health = $('health-'+f.index);
      health.style.setProperty('--fill',f.hp/rules.health*100+'%');
      health.dataset.low = f.hp<=45;
      health.lastElementChild.textContent = f.hp;
      health.setAttribute('aria-label',f.model.name+' 체력 '+f.hp+' / '+rules.health);
      for (const [i,node] of [...$('pips-'+f.index).children].entries()) node.classList.toggle('win',i<f.wins);
      const drive = $('drive-'+f.index);
      drive.style.setProperty('--fill',f.gauge+'%');
      drive.classList.toggle('ready',f.gauge===100);
      drive.firstElementChild.textContent = 'DRIVE '+(f.gauge===100?'READY':f.gauge+'%');
    }
    $('seconds').textContent = Number.isFinite(match.remaining) ? String(Math.ceil(match.remaining/rules.frames)).padStart(2,'0') : '∞';
    $('round-count').textContent = state.mode==='training'?'TRAINING':'ROUND '+match.round;
    let announcement = '';
    let second = '';
    if (match.phase === 'ready') {
      announcement = 'ROUND '+match.round;
      second = match.config.wins+'선승';
    } else if (match.phase === 'round-end') {
      announcement = match.roundWinner===null ? 'DRAW' : match.remaining===0 ? 'TIME UP' : 'K.O.';
      second = match.roundWinner===null?'무승부':match.fighters[match.roundWinner].model.name+' 라운드 승리';
    } else if (motionMessage && match.frame < motionMessage.until && motionMessage.center) {
      announcement = motionMessage.text;
    }
    if (announcement+'|'+second !== lastAnnouncement) {
      lastAnnouncement = announcement+'|'+second;
      $('round-banner').innerHTML = announcement ? '<strong>'+announcement+'</strong>'+(second?'<small>'+second+'</small>':'') : '';
    }
    const feedback = $('hit-message');
    feedback.textContent = motionMessage && match.frame < motionMessage.until && !motionMessage.center ? motionMessage.text : '';
    feedback.classList.toggle('right',motionMessage?.side===1);
    if (state.mode === 'training') {
      const t = match.training, [a,b] = match.fighters, c = match.lastContact;
      $('debug').innerHTML = '<b>'+Math.hypot(a.x-b.x,a.z-b.z).toFixed(2)+' m</b> · '
        +(t.recording?'녹화 '+t.tape.length+' / 600':t.playback?'더미 재생':(a.attack ? a.attack.move.name+' / '+a.attack.age+'F' : '중립'))
        +'<br>'+(c?c.move.name+' · '+c.outcome+(c.advantage!=null?' · '+signed(c.advantage)+'F':'')+(c.amount?' · '+c.amount+' 피해':'')+'<br>':'')
        +'1P '+(a.history.slice(0,7).join(' ‹ ')||'—')+'<br>더미 '+(b.history.slice(0,5).join(' ‹ ')||'—');
    }
  }
  function handleEvents() {
    for (const event of match.drainEvents()) {
      scene.event(event,profile.effects);
      sfx(event);
      if (event.type === 'fight') motionMessage = { center: true, text: 'FIGHT', until: match.frame+29 };
      if (event.type === 'ready') motionMessage = null;
      const messages = { wall: '벽 충돌', guard: 'GUARD', tech: '잡기 풀기', drive: 'RIVAL DRIVE', throw: '잡기 시도' };
      const text = event.type==='hit' ? (event.combo>1?event.combo+' HIT':event.counter?'COUNTER':'') : messages[event.type];
      if (text) motionMessage = { text, until: match.frame+42, side: event.player };
      if (event.type === 'match-end') {
        profile.played++;
        persist();
        openDialog('result');
      }
    }
  }
  function updateHints() {
    const hint = (index, id) => '<kbd>'+nameKey(profile.keyboard[index][id])+'</kbd>';
    const summary = i => hint(i,'left')+' '+hint(i,'right')+' '+hint(i,'up')+' '+hint(i,'down')+' 이동 · '
      +['one','two','three','four'].map(k=>hint(i,k)).join(' ')+' 공격';
    $('control-hints').innerHTML = '<strong>1P</strong> '+summary(0)
      +(state.mode==='local'?' &nbsp; <strong>2P</strong> '+summary(1):' · '+hint(0,'assist')+' DRIVE');
  }

  const getPads = () => [...(navigator.getGamepads?.() || [])].filter(pad => pad?.connected).slice(0,2);
  const padButton = (pad, n) => !!pad?.buttons[n]?.pressed;
  function playerInput(i,pad) {
    const b = profile.keyboard[i], map = profile.pads[i];
    const action = key => pressed.has(b[key]) || latched.has(b[key]) || padButton(pad,map[key]);
    const analogX = pad?.axes[0] || 0, analogY = pad?.axes[1] || 0;
    const x = Number(action('right') || analogX>.48)-Number(action('left') || analogX<-.48);
    const y = Number(action('down') || analogY>.48)-Number(action('up') || analogY<-.48);
    const buttons = action('assist') ? 15 : Number(action('one')) | Number(action('two'))<<1 | Number(action('three'))<<2 | Number(action('four'))<<3;
    return { x,y,buttons };
  }
  function frame(now) {
    const elapsed = Math.min(133,now-(lastTime||now));
    lastTime = now;
    if(state.view==='setup'&&state.setupStep==='fighters'&&!staticMenus.matches&&!dialog.open&&
       !document.hidden&&now-selectionDraw>=1000/24)drawSelection(now);
    const pads = state.view==='battle' || inputCapture ? getPads() : [];
    if (inputCapture?.kind === 'pad') {
      const available = pads[inputCapture.i] || pads[0];
      const active = available?.buttons.findIndex(button => button.pressed) ?? -1;
      if (active === -1) padCaptureArmed = true;
      if (active >= 0 && padCaptureArmed) remap(active);
    }
    if (match && state.view === 'battle') {
      for(let i=0;i<2;i++) {
        const active = padButton(pads[i],profile.pads[i].pause);
        if (active && !lastPadPause[i] && !inputCapture && !dialog.open) openDialog('pause');
        lastPadPause[i] = active;
      }
      if (!dialog.open && !state.suspended) {
        accumulator += elapsed;
        let steps = 0;
        while (accumulator>=tickMs && steps<8 && !dialog.open) {
          const p1 = playerInput(0,pads[0]);
          const p2 = state.mode==='cpu'?neutral:playerInput(1,pads[1]);
          latched.clear();
          match.step([p1,p2]);
          handleEvents();
          accumulator -= tickMs;
          steps++;
        }
        if (steps) { renderHud(); music(); }
      } else accumulator = 0;
      const targetWidth = Math.round(scene.canvas.clientWidth*Math.min(1.5,devicePixelRatio));
      const targetHeight = Math.round(scene.canvas.clientHeight*Math.min(1.5,devicePixelRatio));
      if (!dialog.open || targetWidth !== scene.canvas.width || targetHeight !== scene.canvas.height) {
        scene.render(match,{advance:!dialog.open&&!state.suspended});
      }
    }
    if (previewMove && dialog.open && dialogMode==='moves' && dialogCharacter && !document.hidden) {
      previewAccumulator += elapsed;
      while(previewAccumulator>=tickMs) {
        if(previewMove.leadIn>0)previewMove.leadIn--;
        else {
          previewMatch.step();
          previewMatch.drainEvents();
        }
        previewAccumulator -= tickMs;
      }
      if(previewMatch.clock > previewMove.duration) {
        previewMove = null;
        orientPreview();
      }
      drawPreview();
    }
    requestAnimationFrame(frame);
  }

  function closeDialog() {
    previewMove = null;
    inputCapture = null;
    if (dialog.open) dialog.close();
  }
  function openDialog(mode, argument) {
    if (mode === 'moves' && !match && !argument) return;
    dialogMode = mode; dialogCharacter = argument;
    inputCapture = null;
    clearInput();
    paintDialog();
    if (!dialog.open) dialog.showModal();
    if (mode === 'moves' && roster[argument]) paintPreview(roster[argument]);
    dialog.querySelector('button')?.focus();
  }
  function paintPreview(character) {
    const target = $('preview-target');
    if (!preview) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-label',character.name+' 3D 미리보기');
      try { preview = new SchoolScene(canvas); }
      catch { target.textContent = '3D 미리보기를 열 수 없습니다.'; return; }
    }
    preview.canvas.setAttribute('aria-label',character.name+' 3D 미리보기');
    target.replaceChildren(preview.canvas);
    previewMatch = new Match({ fighters:[character.id,character.id],stage:character.school==='SCH-01'?'ST-01':'ST-02',mode:'training',time:0 });
    Object.assign(previewMatch.fighters[0],{ x:0,z:0,facing:[0,1] });
    target.dataset.stage = previewMatch.config.stage;
    previewFocus = true;
    manualPreviewAngle=false;
    previewMove = null;
    drawPreview();
  }
  function orientPreview(demoTurn=0) {
    const angle = (Number($('preview-yaw')?.value || 0)+demoTurn)*Math.PI/180;
    const [actor,target] = previewMatch.fighters;
    actor.facing = [-Math.sin(angle),Math.cos(angle)];
    target.x = actor.x + actor.facing[0]*2.5;
    target.z = actor.z + actor.facing[1]*2.5;
    if(actor.attack)actor.attack.dir = [...actor.facing];
  }
  function playPreview(command) {
    const character = roster[dialogCharacter];
    const move = character?.moves[command];
    if(!move)return;
    previewMatch = new Match({ fighters:[character.id,character.id],stage:previewMatch.config.stage,mode:'training',time:0 });
    const [actor,target] = previewMatch.fighters;
    actor.x = actor.z = 0;
    actor.gauge = 100;
    orientPreview();
    previewMatch.begin(actor,target,move);
    previewMove = { leadIn:14,duration:move.startup+move.active+move.recovery+20 };
    previewAccumulator = 0;
    previewFocus = true;
    for(const control of dialog.querySelectorAll('[data-preview]'))control.setAttribute('aria-pressed',String(control.dataset.preview==='body'));
    updateReference();
    $('preview-target').scrollIntoView({block:'center'});
    drawPreview();
  }
  function drawPreview() {
    let performing=0;
    if(previewMove) {
      const t=Math.min(1,1-previewMove.leadIn/14,Math.max(0,(previewMove.duration-previewMatch.clock)/14));
      performing=t*t*(3-2*t);
      if(!manualPreviewAngle)orientPreview(performing*57);
    }
    preview?.render(previewMatch,{ inspection:previewFocus,performing,advance:false });
  }
  function updateReference() {
    const c = roster[dialogCharacter], image = dialog.querySelector('.studio-sheet img');
    if(!image || !c)return;
    const head = previewFocus==='portrait';
    image.src='assets/'+(c.appearance||c.portrait)+(head?'-head.jpg':'-reference.jpg');
    image.alt=c.name+(head?' 원본 얼굴':' 원본 정면 전신');
  }
  function actions(entries) {
    return '<div class="dialog-actions">'+entries.map(([key,label,main])=>'<button type="button" class="'+(main?'primary':'quiet')+'" data-action="'+key+'">'+label+'</button>').join('')+'</div>';
  }
  function moveTable(c) {
    return '<p class="hint">'+c.feature+' · f 전진 / b 후진 / d 앉기 / WK 기상</p><div class="table-scroll"><table>'
      +'<thead><tr><th>기술</th><th>입력</th><th>판정</th><th>발동</th><th>활성</th><th>회복</th><th>피해</th><th>가드</th></tr></thead><tbody>'
      +Object.values(c.moves).map(m => '<tr><td>'+(dialogCharacter?'<button type="button" class="move-play" data-play-move="'+m.command+'" aria-label="'+m.name+' 모션 재생">▶ '+m.name+'</button>':m.name)+'</td><td><kbd>'+m.command+'</kbd></td><td>'+levelName[m.level]+'</td><td>'+m.startup+'F</td>'
        +'<td>'+m.active+'F</td><td>'+m.recovery+'F</td><td>'+m.damage+'</td><td>'+(m.tech?'풀기 '+m.tech:signed(m.guard)+'F')+'</td></tr>').join('')+'</tbody></table></div>';
  }
  function controls() {
    const show = i => keys.map(key=>'<tr><td>'+key.label+'</td><td><kbd>'+nameKey(profile.keyboard[i][key.id])+'</kbd></td><td>'+namePad(profile.pads[i][key.id])+'</td></tr>').join('');
    return '<p>상대 반대 방향을 누르면 서서 가드합니다. 아래와 상대 반대 방향을 함께 누르면 하단 가드, 위를 누르거나 아래를 짧게 눌렀다 떼면 횡이동합니다.</p>'
      +'<p>전진·후진 두 번으로 대시합니다. 1+3 또는 2+4로 잡고, 잡힌 쪽은 각각 1 또는 2로 풀 수 있습니다. DRIVE 100에서 네 공격 또는 보조 키를 누르세요.</p>'
      +'<p class="hint">다운 막바지에는 방향 입력으로 굴러 일어나거나 3으로 기상 킥을 사용합니다. 경기 중 Tab으로 기술표를 엽니다.</p>'
      +'<div class="dialog-grid">'+[0,1].map(i=>'<section><h3>'+(i+1)+'P</h3><table><thead><tr><th>입력</th><th>키보드</th><th>패드</th></tr></thead><tbody>'+show(i)+'</tbody></table></section>').join('')+'</div>';
  }
  function settings() {
    const range = (id,label,min,max,step) => '<label class="settings-row">'+label+'<input type="range" data-pref="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+profile[id]+'"></label>';
    const check = (id,label) => '<label class="settings-row">'+label+'<input type="checkbox" data-pref="'+id+'"'+(profile[id]?' checked':'')+'></label>';
    return range('volume','음량',0,1,.05)+check('music','경기 배경음')+range('effects','타격 섬광과 화면 흔들림',0,1,.05)
      +range('scale','UI 글자 크기',.9,1.3,.05)+check('contrast','높은 대비')
      +actions([['map0','1P 입력 설정'],['map1','2P 입력 설정'],['defaults','기본값 복원']]);
  }
  function inputSettings(i) {
    return '<p class="hint" id="capture-hint">변경할 버튼을 선택하세요. 이미 사용 중인 입력은 서로 교환됩니다.</p>'
      +'<div class="table-scroll"><table><thead><tr><th>동작</th><th>키보드</th><th>게임패드</th></tr></thead><tbody>'
      +keys.map(k=>'<tr><td>'+k.label+'</td><td><button type="button" class="quiet" data-bind="keyboard,'+i+','+k.id+'" aria-label="'+k.label+' 키 변경">'+nameKey(profile.keyboard[i][k.id])+'</button></td>'
        +'<td><button type="button" class="quiet" data-bind="pad,'+i+','+k.id+'" aria-label="'+k.label+' 패드 변경">'+namePad(profile.pads[i][k.id])+'</button></td></tr>').join('')
      +'</tbody></table></div>'+actions([['settings','설정으로 돌아가기']]);
  }
  function trainingOptions() {
    const t = match.training;
    const dummy = { stand: '서 있기', guard: '서서 가드', low: '하단 가드', cpu: 'CPU', player: '2P 조작' };
    return '<label class="settings-row">더미 동작<select id="dummy">'+Object.entries(dummy).map(([k,v])=>option(k,v,t.dummy)).join('')+'</select></label>'
      +'<label class="settings-row">공격 범위와 피격 영역 표시<input type="checkbox" data-train="boxes"'+(t.boxes?' checked':'')+'></label>'
      +'<label class="settings-row">체력 자동 회복<input type="checkbox" data-train="recover"'+(t.recover?' checked':'')+'></label>'
      +'<label class="settings-row">DRIVE 자동 충전<input type="checkbox" data-train="autoCharge"'+(t.autoCharge?' checked':'')+'></label>'
      +'<p class="hint">더미 녹화 중에는 2P 입력을 최대 10초 저장합니다. 녹화를 마치면 바로 반복 재생할 수 있습니다.'
      +(t.tape.length?' 현재 '+t.tape.length+'프레임이 저장되어 있습니다.':'')+'</p>'
      +actions([[t.recording?'stop-record':'record',t.recording?'녹화 끝내기':'더미 녹화'],[t.playback?'stop-play':'playback',t.playback?'재생 중지':'반복 재생'],
        ['charge','DRIVE 충전'],['reset-training','위치·체력 리셋']]);
  }
  function result() {
    const [a,b] = match.fighters;
    const c = match.winner === null ? null : match.fighters[match.winner].model;
    return '<div class="result-top">'+(c?picture(c):'<span class="brand-mark" aria-hidden="true">SR</span>')+'<div><h3>'
      +(c ? schools[c.school].name+' · '+c.name+' 승리' : '최종 무승부')+'</h3><p class="score">'+a.wins+' : '+b.wins+'</p></div></div>'
      +'<table><thead><tr><th>경기 통계</th><th>'+a.model.name+'</th><th>'+b.model.name+'</th></tr></thead><tbody>'
      +[['hits','명중'],['blocks','가드'],['maxCombo','최대 콤보'],['damage','입힌 피해']]
        .map(([key,label])=>'<tr><td>'+label+'</td><td>'+a.stats[key]+'</td><td>'+b.stats[key]+'</td></tr>').join('')+'</tbody></table>'
      +actions([['start','재대전',true],['setup','파이터 변경'],['home','메뉴']]);
  }
  function paintDialog() {
    let title, body;
    switch(dialogMode) {
      case 'controls': title='조작법'; body=controls(); break;
      case 'settings': title='설정'; body=settings(); break;
      case 'mapping': title=(dialogCharacter+1)+'P 입력 설정'; body=inputSettings(dialogCharacter); break;
      case 'pause':
        title='일시 정지';
        body=actions([['resume','계속하기',true],['moves','기술표'],['settings','설정'],['start',state.mode==='training'?'훈련 다시 시작':'경기 다시 시작'],['setup','파이터 변경'],['home','메뉴']]);
        break;
      case 'training': title='훈련 옵션'; body=trainingOptions(); break;
      case 'moves': {
        const c = roster[dialogCharacter] || match.fighters[state.movesIndex].model;
        title=c.name+(dialogCharacter?' · 3D 모델과 기술':' 기술표');
        body=(dialogCharacter
          ? '<div class="studio"><figure class="studio-sheet"><img src="assets/'+(c.appearance||c.portrait)+'-reference.jpg" alt="'+c.name+' 원본 정면 전신"><figcaption>'+(c.appearance?'첨부 모델':'원본 시트')+'</figcaption></figure><div id="preview-target" class="fighter-preview"></div></div><div class="preview-tools"><button type="button" class="quiet" data-preview="body" aria-pressed="true">전신</button><button type="button" class="quiet" data-preview="portrait" aria-pressed="false">상반신</button><label class="settings-row">회전<input id="preview-yaw" type="range" min="0" max="360" value="0"></label></div>'
          : actions([['move0','1P '+match.fighters[0].model.name],['move1',(state.mode==='cpu'?'CPU ':state.mode==='training'?'더미 ':'2P ')+match.fighters[1].model.name]]))+moveTable(c);
        break;
      }
      case 'result': title='경기 결과'; body=result(); break;
      case 'leave': title='경기를 종료할까요?'; body=actions([['resume','경기 계속',true],['leave','경기 종료']]); break;
    }
    dialog.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2>'
      +(dialogMode==='result'?'':'<button type="button" class="close" aria-label="닫기" data-action="resume">×</button>')+'</div><div class="dialog-body">'+body+'</div>';
  }
  function remap(value) {
    const { kind, i, key } = inputCapture;
    if (kind==='keyboard' && (!/^[A-Za-z0-9]{1,26}$/.test(value) || value==='Tab')) {
      $('capture-hint').textContent = 'Tab은 기술표 전용입니다. 다른 키를 누르세요.';
      return;
    }
    const group = kind==='keyboard'?profile.keyboard:profile.pads;
    const old = group[i][key];
    for (const idx of kind==='keyboard'?[0,1]:[i]) {
      for(const item of keys) {
        if ((idx!==i || item.id!==key) && group[idx][item.id]===value) group[idx][item.id]=old;
      }
    }
    group[i][key] = value;
    inputCapture = null;
    persist(); applyProfile(); paintDialog();
    dialog.querySelector('[data-bind="'+kind+','+i+','+key+'"]')?.focus();
  }
  function dialogAction(action) {
    switch(action) {
      case 'start': startMatch(); break;
      case 'swap': state.fighters.reverse(); renderSetup('[data-action="swap"]'); break;
      case 'setup-next': advanceSetup(); break;
      case 'setup-back': backSetup(); break;
      case 'resume': closeDialog(); break;
      case 'home': closeDialog(); switchView('home'); break;
      case 'setup': closeDialog(); state.setupStep='fighters'; state.activeSlot=0; switchView('setup'); break;
      case 'leave': closeDialog(); switchView(dialogCharacter); break;
      case 'settings': case 'moves': openDialog(action); break;
      case 'map0': case 'map1': openDialog('mapping',Number(action.at(-1))); break;
      case 'move0': case 'move1': state.movesIndex = Number(action.at(-1)); paintDialog(); break;
      case 'defaults': {
        const { played } = profile;
        profile = { ...defaults(),played };
        applyProfile(); persist(); paintDialog(); notify('기본 설정을 적용했습니다.'); break;
      }
      case 'record':
        Object.assign(match.training,{recording:true,playback:false,tape:[],playhead:0});
        closeDialog(); notify('2P 입력 녹화 중'); break;
      case 'stop-record':
        match.training.recording=false; paintDialog(); break;
      case 'playback':
        if (!match.training.tape.length) { notify('재생할 입력을 먼저 녹화하세요.'); break; }
        Object.assign(match.training,{recording:false,playback:true,playhead:0});
        closeDialog(); break;
      case 'stop-play': match.training.playback = false; paintDialog(); break;
      case 'charge': match.fighters.forEach(f=>{ f.gauge=100; }); closeDialog(); renderHud(); break;
      case 'reset-training': match.resetTraining(); closeDialog(); break;
    }
  }
  document.addEventListener('click',event=>{
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if (Object.hasOwn(d,'home')) changeView('home');
    if (d.nav) changeView(d.nav);
    if (d.mode) {
      state.mode=d.mode; state.activeSlot=0; state.movesIndex=0; state.setupStep='fighters';
      switchView('setup');
    }
    if (d.modal) openDialog(d.modal);
    if (d.character) openDialog('moves',d.character);
    if (d.playMove) playPreview(d.playMove);
    if (d.preview && previewMatch) {
      previewFocus = d.preview==='portrait'?'portrait':true;
      updateReference();
      for(const control of dialog.querySelectorAll('[data-preview]')) control.setAttribute('aria-pressed',String(control===button));
      drawPreview();
    }
    if (d.slot!=null) { state.activeSlot=Number(d.slot); renderSetup('[data-slot="'+d.slot+'"]'); }
    if (d.pick) chooseFighter(d.pick);
    if (d.stage) chooseArena(d.stage);
    if (d.action) dialogAction(d.action);
    if (d.bind) {
      const [kind,index,key] = d.bind.split(',');
      inputCapture={kind,i:Number(index),key};
      padCaptureArmed=false;
      $('capture-hint').textContent = kind==='pad'?'연결한 패드의 버튼을 누르세요. Esc로 취소합니다.':'새 키를 누르세요.';
    }
  });
  $('pause-button').addEventListener('click',()=>openDialog('pause'));
  $('training-options').addEventListener('click',()=>openDialog('training'));
  document.addEventListener('input',event=>{
    const {target} = event;
    if (target.dataset.pref) {
      profile[target.dataset.pref]=target.type==='checkbox'?target.checked:Number(target.value);
      applyProfile();
    }
    if (target.id === 'preview-yaw' && previewMatch) {
      manualPreviewAngle=true;
      orientPreview();
      drawPreview();
    }
  });
  document.addEventListener('change',event=>{
    const {target} = event;
    if (target.dataset.pref) persist();
    if (target.dataset.train) match.training[target.dataset.train]=target.checked;
    if (target.id==='dummy') { match.training.dummy=target.value; match.training.playback=false; }
    if (target.id==='round-wins') state.wins=Number(target.value);
    if (target.id==='round-time') state.time=Number(target.value);
    if (target.id==='difficulty') state.difficulty=Number(target.value);
  });
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    if (dialogMode!=='result') closeDialog();
  });
  window.addEventListener('resize',()=>{
    if(state.view==='setup'&&state.setupStep==='fighters')drawSelection(performance.now());
  });
  document.addEventListener('keydown',event=>{
    if (inputCapture) {
      if (event.repeat) return;
      event.preventDefault();
      if (inputCapture.kind==='keyboard') remap(event.code);
      else if (event.code==='Escape') { inputCapture=null; paintDialog(); }
      return;
    }
    if (dialog.open) return;
    if (state.view==='setup'&&!event.ctrlKey&&!event.metaKey&&!event.altKey) {
      if(event.code==='Escape') {
        event.preventDefault();
        if(!event.repeat)backSetup();
      } else if(!event.target.matches?.('select,input,textarea')) {
        const arena=state.setupStep==='arena';
        if(event.code==='ArrowLeft'||event.code==='ArrowRight') {
          event.preventDefault();
          const list=arena?arenaOrder:fighterOrder;
          const current=arena?state.stage:currentPick();
          const next=list[(list.indexOf(current)+(event.code==='ArrowRight'?1:-1)+list.length)%list.length];
          if(arena)chooseArena(next);
          else chooseFighter(next);
        } else if(event.code==='Enter'&&event.target.matches?.('[data-pick],[data-stage],body')) {
          event.preventDefault();
          if(!event.repeat) {
            if(event.target.dataset.pick)state.fighters[state.activeSlot]=event.target.dataset.pick;
            if(event.target.dataset.stage)state.stage=event.target.dataset.stage;
            advanceSetup();
          }
        }
      }
      return;
    }
    if (state.view!=='battle' || !match || event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    if (code==='Tab' && !event.shiftKey && !event.repeat) {
      event.preventDefault(); openDialog('moves'); return;
    }
    if (profile.keyboard.some(mapping=>mapping.pause===code)) {
      event.preventDefault();
      if (!event.repeat) openDialog('pause');
      return;
    }
    if (profile.keyboard.some(mapping=>Object.values(mapping).includes(code))) {
      event.preventDefault();
      if (!event.repeat) latched.add(code);
      pressed.add(code);
    }
  });
  document.addEventListener('keyup',event=>{ pressed.delete(event.code); });
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',()=>{
    clearInput();
    state.suspended=document.hidden;
    if (!document.hidden) { lastTime=0; accumulator=0; }
  });
  applyProfile();
  requestAnimationFrame(frame);
})();
