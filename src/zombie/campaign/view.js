import { registerGamepadPlayer, navigate } from '../../input/gamepad.js';
import { CombatAudio } from '../../game/combat-audio.js';
import { COURSE_ATTACKS } from '../../game/characters.js';
import { fireFrames } from '../../game/family-fire.js';
import { townActor } from '../../game/family-throw-view.js';
import { journey, styles, dist } from './town.js';
import { family } from './family.js';
import { level, tick, skill, skillRange, inSkillRange, go, aim, dodge, inDanger, msg, fire, LIMIT, TOWER_RANGE } from './battle.js';
import { readCampaign, saveCampaign } from './save.js';
import { renderer } from './renderer.js';

export function mount(root, { isSound, onExit }) {
  const abort = new AbortController(),
    { signal } = abort;
  const elements = new Map(Array.from(root.querySelectorAll('[id]'), (el) => [el.id, el]));
  const $ = (id) => elements.get(id),
    view = $('canvas'),
    pub = './';
  const audio = isSound ? new CombatAudio() : null;
  const keyboard = new Set(),
    pad = new Set();
  const held = {
    has: (key) => keyboard.has(key) || pad.has(key),
    clear() {
      keyboard.clear();
      pad.clear();
    },
  };
  let lastGifts;
  let frameId,
    world,
    draw,
    map,
    unlocked = false,
    lastSaved = 0,
    hasRun = false,
    returnPage = '';
  const portraits = {};
  const round = Math.round;
  const img = {},
    art = (k, path) => {
      const im = (img[k] = new Image());
      im.src = path;
      return im.decode();
    };
  let state,
    modal = 'loading',
    last = 0,
    lastHUD = '';
  const spriteKeys = ['boss', 'lamp', 'flowers', 'bridge'];
  const ready = Promise.all([
    art('map', './town/campaign/valley.webp'),
    ...Object.entries(family).flatMap(([id, f]) => [
      art('body' + id, pub + 'assets/' + (id === 'little' ? 'sister' : id) + '-player.webp'),
      art('arms' + id, id === 'mom' ? fireFrames[0] : pub + 'assets/' + f.icon + '.webp'),
    ]),
    ...spriteKeys.map((k) => art(k, pub + 'town/' + k + '.webp')),
    ...journey.flatMap((a, i) =>
      ['c', i === 2 || i === 8 ? 't' : 'o'].map((k) =>
        art(k + a.id, './town/campaign/' + k + a.id + '.webp'),
      ),
    ),
  ]);
  function selectFamily(id) {
    state = level(state.won ? 0 : state.i, null, id);
    hasRun = true;
    setPortrait(id);
    save();
    resume();
  }
  function setPortrait(id) {
    const f = family[id];
    const face = $('face');
    face.getContext('2d').clearRect(0, 0, 256, 256);
    face.getContext('2d').drawImage(portraits[id], -80, -80, 416, 416);
    face.setAttribute('aria-label', f.name);
    $('attack').querySelector('img').src = img['arms' + id].src;
    $('attack').title = f.weapon + '　点一下连续普攻，再点一下停止';
    $('skill').title = f.skill + '　按 K 看范围，再按 K 释放。' + f.effect + '，持续 ' + f.area.duration + ' 秒';
    $('skill').style.setProperty('--ink', f.ink);
    lastHUD = '';
  }
  function roster() {
    const basics = {
      dad: '命中短暂冰冻',
      mom: '周围溅射 9 点',
      sister: '回程再打 8 点',
      little: '穿过沿途敌人',
    };
    for (const [id, f] of Object.entries(family)) {
      const card = document.createElement('button');
      card.className = 'choice';
      card.style.setProperty('--ink', f.ink);
      card.style.setProperty('--tint', f.color + '54');
      card.innerHTML =
        '<span class="picture"></span><span><b>' +
        f.name +
        '<small>生命 ' +
        f.hp +
        '　跑速 ' +
        f.speed +
        '</small></b>' +
        '<span class="line"><kbd>J</kbd><img alt="" src="' +
        img['arms' + id].src +
        '">' +
        f.weapon +
        '　' +
        f.power +
        ' 点</span>' +
        '<span class="detail">每 ' +
        f.gap +
        ' 秒一发，' +
        basics[id] +
        '</span>' +
        '<span class="line"><kbd>K</kbd><strong>' +
        f.skill +
        '</strong>　冷却 ' +
        f.cd +
        ' 秒</span>' +
        '<span class="detail">' +
        f.effect +
        '<br>持续 ' + f.area.duration + ' 秒　总伤害 ' + (f.area.power * f.area.hits + f.area.bonus) +
        '</span></span>';
      const drawActor = townActor(id, img['body' + id], img['arms' + id]);
      const portrait = drawActor({ walk: 0, aim: 1, facing: 1 }, 0, true).image;
      card.firstChild.append(portrait);
      portraits[id] = portrait;
      card.onclick = () => selectFamily(id);
      $('family').append(card);
    }
  }
  function hud(s) {
    const boss = s.monsters.find((z) => z.boss),
      n = s.i + 1;
    const clock = Math.ceil(Math.max(0, LIMIT - s.time));
    const f = family[s.id],
      wait = Math.max(0, s.readyAt - s.time),
      danger = inDanger(s);
    $('skill').querySelector('i').style.width = 100 * (1 - wait / f.cd) + '%';
    const area = s.isAiming ? skillRange(s) : null;
    const targets = area ? s.monsters.filter(z => inSkillRange(area, z)).length : 0;
    const active = s.zones.length ? Math.ceil(s.zones[0].duration - s.zones[0].age) : 0;
    const key = [
      s.isAiming,
      targets,
      active,
      clock,
      Math.ceil(wait),
      held.has('j'),
      s.hero.hp,
      boss?.hp,
      s.toast,
      s.time < s.tip,
      s.started,
      danger,
      s.id,
      s.i,
      s.wave,
      s.step,
      s.auto,
      s.spawn,
      dist(s.hero, s.fort) < TOWER_RANGE,
      s.monsters.length,
      s.life,
      !!boss,
      s.fort.hp,
    ].join();
    if (key === lastHUD) return;
    lastHUD = key;
    $('time').textContent =
      String(Math.floor(clock / 60)).padStart(2, '0') + ':' + String(clock % 60).padStart(2, '0');
    $('clock').classList.toggle('urgent', clock <= 15);

    $('skill').disabled = wait > 0 || s.step === 'exit';
    $('aimHelp').hidden = !s.isAiming;
    $('targetCount').textContent = '圈内 ' + targets + ' 只';
    $('skill').classList.toggle('aiming', s.isAiming);
    const caption = $('skill').querySelector('span');
    if (s.isAiming) caption.textContent = '确认释放';
    else if (active) caption.textContent = f.skill + ' ' + active + ' 秒';
    else caption.textContent = wait ? '冷却 ' + Math.ceil(wait) + ' 秒' : f.skill;

    $('attack').classList.toggle('active', held.has('j'));
    $('health').textContent = s.hero.hp;
    $('hp').firstChild.style.width = (100 * s.hero.hp) / f.hp + '%';
    $('bossbar').hidden = !boss;
    if (boss) {
      $('bossbar').querySelector('span').textContent = s.a.boss + '　' + boss.hp + ' / ' + boss.max;
      $('bossbar').querySelector('b').style.width = (100 * boss.hp) / boss.max + '%';
    }
    $('notice').hidden = s.time >= s.tip || !!boss;
    $('notice').textContent = s.toast;
    $('hint').hidden = s.started || s.isAiming;
    $('name').textContent = '第 ' + n + ' 关　' + s.a.name;
    const cue = {
      seek: [
        '靠近第 ' + (s.wave + 1) + ' 颗水晶',
        '守住这一波，获得「' + s.a.gifts[s.wave] + '」',
        '去水晶旁',
      ],
      defend: [
        '第 ' + (s.wave + 1) + ' 波　守住水晶',
        '第 ' + s.spawn + ' / ' + s.packs + ' 批　水晶 ' + s.life + ' / 5',
        '回防水晶',
      ],
      siege: [
        '拆掉' + s.a.tower,
        (dist(s.hero, s.fort) < TOWER_RANGE ? '攻击敌塔，躲开红圈　' : '走进金圈才能拆塔　') +
          s.fort.hp +
          ' / ' +
          s.fort.max,
        '靠近敌塔',
      ],
      boss: [
        '最后一波　' + (boss ? '打败 BOSS' : '清掉守军'),
        (boss ? s.a.skill + '　' : '') + '还剩 ' + s.monsters.length + ' 只',
        boss ? '追赶首领' : '追赶守军',
      ],
      exit: [
        '关口已开　' + (n === 9 ? '冲向终点' : '跑到' + journey[n].name),
        '时间到之前，穿过金色路标',
        n === 9 ? '冲向终点' : '跑向关口',
      ],
    }[s.step];
    $('mission').textContent = cue[0];
    $('sub').textContent = cue[1];
    $('way').textContent = danger ? '快躲开' : cue[2];
    $('way').classList.toggle('danger', danger);
    $('way').title = danger ? '跑到旁边的安全位置' : '按当前可走的路前往目标';
    $('mark').src =
      img[
        s.step === 'boss'
          ? 'boss'
          : s.step === 'exit'
            ? 'lamp'
            : s.step === 'siege'
              ? (s.i === 2 || s.i === 8 ? 't' : 'o') + s.a.id
              : 'c' + s.a.id
      ].src;
    $('attack').setAttribute('aria-pressed', s.auto);
    $('attack').querySelector('span').textContent = s.auto ? '停止' : '普攻';
    const giftsKey = s.i + '-' + s.gifts;
    if (lastGifts === giftsKey) return;
    lastGifts = giftsKey;
    $('buffs').innerHTML = s.a.gifts
      .slice(0, s.gifts)
      .map(
        (t, i) =>
          '<span title="' +
          styles[s.i][i] +
          '"><img src="' +
          img['c' + s.a.id].src +
          '" alt="">' +
          t +
          '</span>',
      )
      .join('');
  }
  function drawAll() {
    if (!state) return;
    draw(state);
    hud(state);
    map($('radar').firstChild, state, false);
  }
  function resize() {
    const r = view.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const p = Math.min(devicePixelRatio || 1, 2, 2100 / r.width);
    view.width = round(r.width * p);
    view.height = round(r.height * p);
    drawAll();
  }
  function resume() {
    if (audio && !unlocked)
      audio
        .unlock()
        .then(() => (unlocked = true))
        .catch(() => {});

    modal = '';
    held.clear();
    root.querySelector('main').inert = false;
    $('cover').hidden = true;
    last = performance.now();
    drawAll();
  }
  function save() {
    if (!hasRun) return true;
    const ok = saveCampaign(state);
    $('save-error').hidden = ok;
    if (ok) lastSaved = state.time;
    return ok;
  }
  function leave() {
    if (save()) onExit();
  }
  function retry() {
    selectFamily(state.id);
  }
  function pickFrom(page) {
    returnPage = page;
    overlay('pick');
  }
  function overlay(type) {
    if (!state) return;
    const s = state;
    held.clear();
    modal = type;
    s.isAiming = false;
    if (type === 'pause' || type === 'map' || type === 'lost' || type === 'win') save();
    const entry = type === 'entry';

    const pick = type === 'pick',
      full = type === 'map',
      win = type === 'win',
      lost = type === 'lost';
    root.querySelector('main').inert = true;
    $('cover').hidden = false;
    $('sheet').classList.toggle('wide', full);
    $('family').hidden = !pick;
    $('sheet').classList.toggle('pick', pick);
    $('avatar').hidden = full || pick;
    $('atlas').hidden = !full;
    $('avatar').src = img[lost ? 'boss' : 'c' + s.a.id].src;
    $('title').textContent = entry
      ? '接着守护小镇？'
      : pick
        ? '谁来守住小镇？'
        : full
          ? '全镇路线'
          : win
            ? '九关全部通过！'
            : lost
              ? s.lost
              : '休息一下';
    const gifts = s.a.gifts
      .slice(0, s.gifts)
      .map((t, i) => t + '　' + styles[s.i][i])
      .join('\n');
    $('detail').textContent = entry
      ? family[s.id].name +
        '　第 ' +
        (s.i + 1) +
        ' 关　' +
        s.a.name +
        '\n还剩 ' +
        $('time').textContent +
        '　已守住 ' +
        s.gifts +
        ' 颗水晶'
      : pick
        ? hasRun && !s.won
          ? '选好家人后，从本关入口重新出发。'
          : '每关 3 分钟。按 K 看范围，移动选好位置，再按 K 放大招。'
        : full
          ? '红点是' + family[s.id].name + '，蓝点是目标。黄底是当前关卡。看地图时暂停计时。'
          : win
            ? '你守住了 18 颗水晶，拆掉了 9 座塔，打败了 9 个首领。'
            : lost
              ? '第 ' +
                (s.i + 1) +
                ' 关　' +
                s.a.name +
                '\n' +
                (s.step === 'exit' ? '打赢了还要在倒计时结束前跑过关口。' : '再试一次，从本关入口出发。')
              : '每关 3 分钟，先守两颗水晶，再拆敌塔。\n打败首领和守军，跑过关口才算赢。\n\n点地面或用方向键、WASD 移动。\n按住 J 普攻，点击普攻按钮可以连续攻击。\n按 K 看范围，移动选好位置，再按 K 放「' +
                family[s.id].skill +
                '」，冷却 ' +
                family[s.id].cd +
                ' 秒。\n瞄准时 Esc 取消，平时空格或 Esc 暂停。\n手柄用左摇杆移动，X 普攻，Y 瞄准和释放，B 取消。' +
                (gifts ? '\n\n本关本领\n' + gifts : '');
    if (full) map($('atlas'), s, true);
    const box = $('sheet').querySelector('.buttons');
    box.replaceChildren();
    function option(t, fn, primary) {
      const b = document.createElement('button');
      b.textContent = t;
      b.onclick = fn;
      if (primary) b.className = 'major';
      box.append(b);
      return b;
    }

    function back(label, fn) {
      option(label, fn).dataset.gamepadBack = '';
    }
    if (pick) {
      if (returnPage) back('返回', () => overlay(returnPage));
      else back('回地图', onExit);
    } else if (win) {
      option('再闯一次', () => pickFrom('win'), true);
      back('回地图', leave);
    } else if (lost) {
      option('重试本关', retry, true);
      option('换人重试', () => pickFrom('lost'));
      back('回地图', leave);
    } else {
      const resumeButton = option('继续闯关', resume, true);
      resumeButton.dataset.gamepadResume = '';
      if (!entry) resumeButton.dataset.gamepadBack = '';
      if (type === 'pause') option('重试本关', retry);
      if (!full) {
        option('换人重试', () => pickFrom(type));
        const exitButton = option(entry ? '回地图' : '保存并回地图', leave);
        if (entry) exitButton.dataset.gamepadBack = '';
      }
    }
    $('sheet').scrollTop = 0;
    $('sheet').focus({ preventScroll: true });
  }
  function frame(now) {
    if (!modal && state?.started) {
      let delta = Math.max(0, (now - last) / 1000);
      const { step, i, counts, kills, id } = state,
        hp = state.hero.hp;
      while (delta > 0 && !state.won && !state.lost) {
        const dt = Math.min(delta, 1 / 60);
        state = tick(state, dt, held);
        delta -= dt;
      }
      if (i !== state.i || step !== state.step || state.time - lastSaved >= 3) save();
      if (i !== state.i || (state.step !== step && step === 'defend')) audio?.play('checkpoint');
      if (step !== 'boss' && state.step === 'boss') audio?.play('boss-warning');
      if (step === 'boss' && state.step === 'exit') audio?.play('boss-defeat');
      if (state.hero.hp < hp) audio?.play('player-hurt');
      if (state.counts > counts) audio?.play(COURSE_ATTACKS[id].kind + ':fire');
      if (state.kills > kills) audio?.play(COURSE_ATTACKS[id].kind + ':defeat');
      drawAll();
      if (state.lost || state.won) overlay(state.lost ? 'lost' : 'win');
      else if (!$('save-error').hidden) overlay('pause');
    }
    last = now;
    frameId = requestAnimationFrame(frame);
  }
  function guide() {
    if (modal) return;
    const s = state;
    if (inDanger(s)) {
      dodge(s);
      return;
    }
    go(s, aim(s));
    const stop = { defend: 16, seek: 15, siege: 43, boss: 50, exit: 0 }[s.step];
    while (s.path.length && dist(s.path.at(-1), aim(s)) < stop) s.path.pop();
  }
  $('way').onclick = guide;
  function useSkill(input) {
    if (modal) return;
    if (skill(state)) {
      audio?.play('skill');
    } else if (state.isAiming) {
      $('aimKeys').textContent = input === 'touch' ? '移动选位，再点确认' : '移动选位，再按 ' + input + ' 释放';
      $('cancelAim').textContent = input === 'touch' ? '取消' : (input === 'Y' ? 'B' : 'Esc') + ' 取消';
    }
    drawAll();
  }
  function cancelAim() {
    if (modal || !state.isAiming) return;
    state.isAiming = false;
    drawAll();
  }
  $('cancelAim').onclick = cancelAim;
  $('skill').onclick = () => useSkill('touch');
  $('attack').onclick = () => {
    if (!modal) {
      state.started = true;
      state.auto = !state.auto;
      hud(state);
    }
  };
  $('radar').onclick = $('map').onclick = () => overlay('map');
  $('pause').onclick = () => overlay('pause');

  $('way').title = '按当前可走的路前往目标';
  view.onpointerdown = (e) => {
    if (modal || e.button !== 0) return;
    const r = view.getBoundingClientRect();
    go(state, {
      x: world.x + ((e.clientX - r.left) / r.width) * world.w,
      y: world.y + ((e.clientY - r.top) / r.height) * world.h,
    });
  };
  function keydown(e) {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey || !state) return;
    if (modal && k === 'tab') {
      // 只在当前弹窗可见的按钮间切换。
      const items = [...$('sheet').querySelectorAll('button:enabled')].filter(
        (el) => el.getClientRects().length,
      );
      if (items.length) {
        const index = items.indexOf(document.activeElement);
        const next =
          index < 0
            ? e.shiftKey
              ? items.length - 1
              : 0
            : (index + (e.shiftKey ? -1 : 1) + items.length) % items.length;
        e.preventDefault();
        items[next].focus();
      }
      return;
    }
    if (k === ' ' && modal && e.target.tagName === 'BUTTON') return;
    if (k === 'escape' || k === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      if (!modal && k === 'escape' && state.isAiming) cancelAim();
      else if (!modal) overlay('pause');
      else if (modal && k === 'escape') $('sheet').querySelector('[data-gamepad-back]')?.click();
      else if (modal === 'pause' || modal === 'map') resume();
      return;
    }
    if (modal) {
      if (k.startsWith('arrow')) {
        e.preventDefault();
        navigate($('sheet'), k.slice(5));
      }
      return;
    }
    if (k === 'k') {
      e.preventDefault();
      if (!e.repeat) useSkill('K');
      return;
    }
    if (['w', 'a', 's', 'd', 'j', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(k)) {
      e.preventDefault();
      keyboard.add(k);
      state.started = true;
      if (k === 'j' && !e.repeat) {
        const count = state.counts;
        fire(state, held);
        if (state.counts > count) audio?.play(COURSE_ATTACKS[state.id].kind + ':fire');
      }
    }
  }
  function rest() {
    held.clear();
    if (!modal && state) overlay('pause');
  }
  const unregister = registerGamepadPlayer({
    isActive: () => !modal,
    release: () => pad.clear(),
    pause: rest,
    input({ actions, direction, vertical }) {
      const cast = actions.has('spell') && !pad.has('k');
      pad.clear();
      if (direction) pad.add(direction > 0 ? 'd' : 'a');
      if (vertical) pad.add(vertical > 0 ? 'w' : 's');
      if (actions.has('attack')) pad.add('j');
      if (actions.has('spell')) pad.add('k');
      if (actions.has('back')) cancelAim();
      else if (cast) useSkill('Y');
      if (direction || vertical || actions.has('attack')) state.started = true;
    },
  });
  window.addEventListener('keydown', keydown, { signal });
  window.addEventListener('keyup', (e) => keyboard.delete(e.key.toLowerCase()), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) rest();
    },
    { signal },
  );
  window.addEventListener('blur', rest, { signal });
  window.addEventListener('pagehide', save, { signal });
  window.addEventListener(
    'garden:prepare-close',
    (event) => {
      if (!save()) event.preventDefault();
    },
    { signal },
  );
  ready
    .then(() => {
      if (signal.aborted) return;
      ({ world, draw, map } = renderer(view, img));
      roster();
      const saved = readCampaign();
      hasRun = !!saved;
      state = saved || level(0);
      setPortrait(state.id);
      lastSaved = state.time;
      resize();
      overlay(!saved ? 'pick' : state.won ? 'win' : state.lost ? 'lost' : 'entry');
      const observer = new ResizeObserver(resize);
      observer.observe(view);
      signal.addEventListener('abort', () => observer.disconnect());
      document.fonts.ready.then(() => {
        if (!signal.aborted) resize();
      });
      frameId = requestAnimationFrame(frame);
    })
    .catch((e) => {
      if (signal.aborted) return;
      console.error(e);
      $('title').textContent = '小镇没能打开，请重新进入';
      const back = document.createElement('button');
      back.textContent = '回地图';
      back.onclick = onExit;
      $('sheet').querySelector('.buttons').replaceChildren(back);
    });
  return () => {
    abort.abort();
    cancelAnimationFrame(frameId);
    unregister();
    audio?.close();
  };
}
