import { OBLIQUE, liftY, overlapsDepth, placeAt, projectX, viewZ } from '../../shared/courses/depth-layout.js';
import { CourseLens } from './course-camera.js';
import { courseImages, courseView } from './course-view.js';
import { familyThrowView } from './family-throw-view.js';
import { bodyCenter } from './family-motion.js';
import { fireFrames } from './family-fire.js';
import { tickBells } from './course-actions.js';
import { BOARD_H, BOARD_UNIT, BOARD_W, PAINT_ZOOM, paintedContains } from '../../shared/courses/painted-ground.js';
import { PAINTED_DETOURS, PAINTED_ROUTES } from '../../shared/courses/painted-routes.js';
import { coursePaintedHint, coursePaintedPercent, ensurePaintedPlayer, isOnPaintedPath, paintWorld, placePaintedPlayer, stepPaintedCourse, syncPaintedCourse } from './painted-course.js';
import { mountPaintedView } from './painted-view.js';
import { airParticles } from './air-particles.js';
import { pushInWind } from '../../shared/trails/wind.js';
import { fieldHint, recoverFieldCargo, stepField, syncField } from '../../shared/trails/field-progress.js';
import { fieldImages } from './field-views.js';
import { trailMaterial } from './trail-art.js';
import { advanceStory, syncStory, storyHint } from '../../shared/story-mechanisms.js';
import { storyImages } from './story-views.js';
import { addNetView } from './safety-net-view.js';
import { VALLEY_IMAGES, WATER_NOTICES, valleyHint } from './flower-valley-view.js';
import { syncWaterRoutes, waterUnderfoot } from '../../shared/flower-valley.js';
import { forestHint, stepForestRescue } from './forest-rescue.js';
import { FOLLOWING, HOME, syncForestRoutes } from '../../shared/forest-rescue.js';
import { saveProjectiles, restoreProjectiles } from './projectile-state.js';
import { applyCycleHealth, cycleModifiers } from '../../shared/adventure-cycle.js';
import { stepMagic, consumeMagicShield, shieldCounter, newMagic } from './magic.js';
import { padPlayIntent } from './pad-shortcuts.js';
import { COURSE_PLAYER_SCALE, courseAdventure, courseSurvival, fireCourseAttack } from './course-play.js';
import { CHARACTERS, takeDamage, newSurvival, migrateSurvival, reviveSurvival, applyWeaponTalent, bloomAtHit } from './characters.js';
import { resourcesFor, damageWithBuild, recordDefeat, completeEncounter, tickResources, useRecovery, heal } from './expedition.js';
import { newRoomState, currentRoom, stepRoom, recordCombo, recordHurt, doorAt, enterDoor, walkIntoRoom, stallAt, isStallSold, isRoomCleared, roomProgress, starTotal, encounterBarrier } from './rooms.js';
import { roomEnemyGuide } from './room-guide.js';
import { openRoomReward, rerollReward, buyStall, SHOP_ITEMS } from './room-rewards.js';
import { DOOR_REWARDS, ROOM_KINDS, PUZZLES, createRoomWorld } from '../../shared/room-world.js';
import { LAYER } from '../../shared/room-terrain.js';
import { setCounts, setLevel } from './sets.js';
import { DIFFICULTIES, DEFAULT_DIFFICULTY, difficultyOf, getPlaySettings } from './difficulty.js';
import { RoomViews, ROOM_IMAGES } from './room-view.js';
import * as THREE from 'three';
import { currentBoss, stepBosses, constrainBossArena, areBossesDefeated, bossStatus } from './bosses.js';
import { collectGrowth, grow, weaponDamage } from './growth.js';
import { starterAdventure } from './starter-build.js';
import { newCombatLoot, rollCombatLoot, lootPosition, nearbyLoot, chooseLifeLoot, LIFE_CHOICES } from './combat-loot.js';
import { MONSTERS, WEAPONS } from '../../shared/adventure-catalog.js';
import { newAdventure, newJourney, upgradePower, activeWeapons, weaponRank, weaponShotCount, migrateAdventure, tickEffects, chooseReward, recycleReward } from './adventure.js';
import { fireLoadout, fireBurstSkill, stepAdventureWave, areaAttack, attackSource } from './adventure-combat.js';
import { ATTACK_KEYS, HANDLED_KEYS, SWITCH_KEY, currentWeapon, switchWeapon } from './attack-bindings.js';
import { skillOptions, selectSkill as pickSkill, selectedSkillId, skillUnavailableMessage } from './skill-selection.js';
import { SPELLS, BURST_SKILLS, isBurstSkill, isChargeSpell } from '../../shared/combat-catalog.js';
import { stepAdventureEnemies, releaseCandyChildren } from './adventure-enemies.js';
import { createPlayer, landingDamage, rescue, revivalPoint } from './physics.js';
import { courseContinuePoint } from '../../shared/courses/build-course.js';
import { createFrameClock } from '../frame-clock.js';
import { balloonCeiling, beginCrawl, caveForPlayer, caveMouthAt, climbEntryAt, stepTraversal } from './traversal.js';
import { DESERT_IMAGES, TRAVERSAL_IMAGES, TraversalViews } from './traversal-view.js';
import { addSunlightDeck } from './oasis-light.js';
import { campaignScore } from '../../shared/campaign.js';
import { moveCampaignPlatforms } from './combat.js';
import { SkillEffects, SKILL_ART } from './skill-effects.js';
import { touchEnemy, touchSpring, saveEnemy, restoreEnemy } from './enemies.js';
import { ICICLE_SIZE, hazardState, icicleTargets, stepMechanisms, touchingHazard, takeRoomSupply, mechanismSave, restoreMechanisms } from './hazards.js';
import { LEVELS, themeFor } from '../../shared/levels.js';
import { COLLECTIBLES, LEVEL_COLLECTIBLES } from './collectibles.js';
import { ensurePainting, collectPiece, placePiece, paintingProgress, pieceCounts, convertSparePieces, paintingForTheme, boardAt } from './painting.js';

const STEP = 1 / 120;
export const COURSE_HOP_FOLLOW = 0.22;
export const COURSE_BODY_MID = 0.43;
// 平台素材只取画着台面的那一截。前一张表是上下两条边占图高的比例，后一张是像素框：左、上、右、下。
// 叠在别的落脚面上方的平台，贴图最厚画到这么多。一层高 2.4，下面还剩 1.5，普通小怪站得进去。
export const THIN_ART = 0.9;
export const PLATFORM_CROPS = { ice: [205/724, 550/724], gear: [145/724, 668/724], raft: [30/128, 94/128] };
export const TERRAIN_CROPS = { bank: [11, 71, 2159, 654], cookie: [12, 173, 2160, 572], rock: [11, 112, 2161, 667], blocks: [36, 207, 2135, 577], cloud: [19, 174, 2148, 580] };

// 两端各保留一次原画的圆边，中间往返取同一段纹理，交界处两侧用的是同一列像素。
function continuousTerrainGeometry(tileCount) {
  const segments = tileCount * 2 + 1;
  const geometry = new THREE.PlaneGeometry(1, 1, segments);
  const { position, uv } = geometry.attributes;
  for (let column = 1; column < segments; column++) {
    const x = (column - .5) / (segments - 1) - .5;
    const u = column % 2 === 1 ? .25 : .75;
    for (const vertex of [column, column + segments + 1]) {
      position.setX(vertex, x);
      uv.setX(vertex, u);
    }
  }
  return geometry;
}

export class GardenEngine {
  constructor(host, { seed, count, level = LEVELS[0], onComplete, onUpdate, onPause, onReady, onError, onSound, onReward, onLifeLoot, onLifeChange, onAlbum, onPainting, onSkillPicker, onCheckpoint, character = 'sister', survival, adventure, difficulty, locked }) {
    this.host = host;
    // onSkillPicker 也要记进来：漏了它，「选技能」按钮和手柄 View 键只会暂停，面板不弹。
    this.callbacks = { onUpdate, onPause, onReady, onError, onSound, onComplete, onReward, onLifeLoot, onLifeChange, onAlbum, onPainting, onSkillPicker, onCheckpoint };
    const state = survival || newSurvival(character);
    this.stage = level; this.level = themeFor(level);
    this.survival = level.structure === 'course' ? courseSurvival(state) : migrateSurvival(state);
    this.adventure = level.structure === 'course' ? courseAdventure(seed, adventure) : migrateAdventure(structuredClone(adventure || newAdventure(seed, 1)));
    this.world = createRoomWorld(seed, level, this.adventure.cycle);
    // 选门闯房间：房间进度单独记，难度和画册里还没解锁的东西跟着这次冒险走。
    this.roomState = newRoomState(this.world);
    // 每个世界一幅没画完的画，画片和进度跟着这次冒险走。
    if (!this.world.course) ensurePainting(this.adventure, this.world.themeId);
    this.paintingOpen = false;
    this.spellHits = 0; this.isInteracting = false; this.attackPresses = new Set(); this.rewardAt = 0;
    this.applyRoomRules(difficulty, locked);
    this.journey = newJourney(); this.levelKey = `${level.id}:${seed}`; this.attackGate = { next: 0 }; this.enemyShots = []; this.enemyShotViews = new Map();
    this.claimedSupplies = []; this.hazardViews = new Map(); this.supplyViews = new Map();
    this.combatLoot = newCombatLoot(); this.lootViews = new Map();
    this.damageNumbers = []; this.damageSequence = 0;
    this.seed = seed; this.defeatedIds = []; this.visited = new Set(); this.waves = []; this.switchViews = new Map();
    this.platforms = this.world.platforms;
    this.collectibleKinds = this.world.treasures.map(t => t.kind);
    this.collectedIds = []; this.pickups = [];
    this.isCompleted = false; this.furthestPlatform = 0; this.isDisposed = false;
    this.isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isPaused = true; this.keys = new Set(); this.touch = new Set(); this.gamepad = new Set(); this.gamepadDirection = 0; this.jumps = [false, false]; this.courseUseHeld = false;
    this.collected = 0; this.distance = 0; this.checkpoint = 0; this.elapsed = 0;
    // 房间的起点正中可能放着弹簧，出生和进门都站在左边一点。
    this.players = [createPlayer(this.world.start, -2)];
    this.players[0].character = this.survival.character;
    this.players[0].isCourse = !!this.world.course;
    if(adventure)for(const effect of this.adventure.magic.active){effect.x=this.players[0].x;effect.y=this.players[0].y+1;effect.hitIds=[];}
    this.checkpointId = this.world.start.id;
    this.platformViews = new Map(); this.treasureViews = new Map(); this.enemyViews = new Map(); this.enemyMarkers = new Map();
    this.textures = []; this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#faf4e6');
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.world.course ? this.coursePixelRatio() : Math.min(window.devicePixelRatio, 1.25));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.setAttribute('aria-label', '花园王国三维跳台场景');
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.OrthographicCamera(-18, 18, 10, -10, 0.1, 150);
    this.cameraX = 16; this.cameraY = 6;
    this.scene.add(new THREE.HemisphereLight('#fffaf0', '#b8a58c', 2.4));
    const sun = new THREE.DirectionalLight('#ffffff', 2.1);
    sun.position.set(-8, 18, 16); this.scene.add(sun);
    this.boxGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.planeGeometry = new THREE.PlaneGeometry(1, 1);
    this.resources = [this.boxGeometry, this.planeGeometry];
    if (this.world.course) {
      this.courseLens = new CourseLens();
      this.resources.push(this.courseLens);
    }
    this.abort = new AbortController();
    const options = { signal: this.abort.signal };
    window.addEventListener('keydown', event => this.keyDown(event), options);
    this.heldKeys = new Set();
    window.addEventListener('keyup', event => {this.keys.delete(event.code);this.heldKeys.delete(event.code);}, options);
    const releasePointer = () => { for (const key of this.heldKeys) if (key.startsWith('touch:')) this.heldKeys.delete(key); };
    window.addEventListener('pointerup', releasePointer, options);
    window.addEventListener('pointercancel', releasePointer, options);
    window.addEventListener('blur', () => this.requestPause(), options);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.requestPause(); }, options);
    this.renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); this.requestPause(); onError('画面暂时休息了，请回首页重新出发。'); }, options);
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(host); this.resize();
    this.accumulator = 0;
    this.clock = createFrameClock({ maxCatchUpMs: 60 });
    this.frame = requestAnimationFrame(time => this.animate(time));
    this.load();
  }
  async load() {
    try {
      const loader = new THREE.TextureLoader();
      const surfaceImage = this.level.surface || 'grass-texture';
      const storyBackdrop = this.world.expedition && {family:'clock-town-sky',snow:'snow-expedition-ridge'}[this.level.id];
      const layers = this.world.course ? courseImages(this.world.course.id) : [];
      const landscape = layers[0] || (this.world.field === 'beach' ? 'paper-texture' : storyBackdrop || (this.world.valley ? 'water-valley' : ['rainbow','family','meadow'].includes(this.level.id) ? 'landscape-new-drawing' : { forest: 'landscape-forest', sweet: 'landscape-sweet', desert: 'landscape-desert' }[this.level.id] || this.level.image));
      const isDesert = this.level.id === 'desert';
      const poseNames = Object.keys(CHARACTERS).flatMap(character => ['climb', 'crawl'].map(pose => `${character}-${pose}`));
      this.isNewLandscape = landscape === 'landscape-new-drawing' || !!this.world.valley || !!storyBackdrop;
      const names = [...new Set([landscape, ...layers, ...fieldImages(this.world), ...storyImages(this.world), ...(this.world.valley ? VALLEY_IMAGES : []), ...Object.values(CHARACTERS).flatMap(c => [c.image, c.attack]), ...poseNames, ...TRAVERSAL_IMAGES, ...(isDesert ? DESERT_IMAGES : []), 'flower', 'collectible-rainbow', 'light-wave', 'enemy-burst', 'treehouse-tall', ...(this.world.forest ? ['forest-hollow', 'forest-root-hall', 'forest-nest', 'forest-owlet', 'forest-vine'] : []), 'platform-raft', 'platform-ice', 'platform-gear', 'platform-conveyor', 'island-lighthouse', 'castle-cutaway', 'street-house', 'windmill-tall', 'platform-awning', surfaceImage,
        'sister-boomerang', 'collectible-heart', 'lift-leaf', 'spring-flower', 'bridge-rope', 'checkpoint-flag', 'collectible-star', 'magic-bubble', 'hot-air-balloon',
        ...LEVEL_COLLECTIBLES[this.level.id].map(id => COLLECTIBLES[id].image), 'new-drawing-tower', 'new-drawing-flowers', 'trap-pendulum', 'trap-thorns', 'trap-steam', 'terrain-blocks', 'platform-cloud', 'life-potion', 'supply-medkit', 'flame-stream', 'collectible-snowflake', 'upgrade-frost', 'upgrade-chain', 'boss-gate', 'boss-chest', 'terrain-bank', 'terrain-cookie', 'terrain-rock', ...ROOM_IMAGES, ...Object.values(MONSTERS).map(m => m.image), ...Object.values(MONSTERS).flatMap(m => m.shot ? [m.shot] : []), ...Object.values(WEAPONS).map(w => w.image), ...Object.values(BURST_SKILLS).map(w => w.image), ...Object.values(SPELLS).map(w => w.image), ...this.world.enemies.filter(e=>e.isBoss && e.image).map(e=>e.image), ...this.world.enemies.flatMap(e=>(e.skills || []).map(skill=>skill.image))])];
      const textures = await Promise.all(names.map(async name => {
        const texture = await loader.loadAsync(`./assets/${name}.webp`);
        if (this.isDisposed) { texture.dispose(); return texture; }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        this.textures.push(texture); return texture;
      }));
      if (this.isDisposed) return;
      const textureFor = name => textures[names.indexOf(name)];
      // 画板的底稿用女儿的原画，跟首页轮播同一批图。
      const painting = paintingForTheme(this.world.themeId);
      if (painting) {
        const texture = await loader.loadAsync(painting.source);
        if (this.isDisposed) { texture.dispose(); return; }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        this.textures.push(texture);
        this.paintingTexture = texture;
      }
      // 彩笔素材都是平面，翻面也只画一次；双面透明材质的默认两遍绘制只会增加开销。
      const spriteMaterial = name => this.material(new THREE.MeshBasicMaterial({ map: textureFor(name), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, forceSinglePass: true }));
      this.textureFor = textureFor; this.spriteMaterial = spriteMaterial;
      const grass = textureFor(surfaceImage);
      grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(2, 1);
      if (this.world.valley) this.waterMaterials = { bank: spriteMaterial('water-bank'), 'water-leaf': spriteMaterial('water-leaf'), 'water-lily': spriteMaterial('water-lily'), 'water-treadle': spriteMaterial('platform-raft') };
      this.grassMaterial = this.material(new THREE.MeshStandardMaterial({ map: grass, color: this.level.topColor || '#ffffff', roughness: 1 }));
      this.collectibleMaterials = Object.fromEntries([...new Set([...LEVEL_COLLECTIBLES[this.level.id], ...this.collectibleKinds])].map(id => [id, spriteMaterial(COLLECTIBLES[id].image)]));
      this.waveMaterial = spriteMaterial('light-wave'); this.burstMaterial = spriteMaterial('enemy-burst');
      this.starMaterial = spriteMaterial('collectible-star'); this.treeMaterial = spriteMaterial('treehouse-tall');
      const effectArt = new Map([['light-wave',this.waveMaterial],['collectible-star',this.starMaterial]]);
      const effects = Object.fromEntries(Object.entries(SKILL_ART).map(([key, name]) => {
        if (!effectArt.get(name)) effectArt.set(name,spriteMaterial(name));
        return [key,effectArt.get(name)];
      }));
      if (this.world.course) {
        const fire = await Promise.all(fireFrames.map(src => loader.loadAsync(src)));
        if (this.isDisposed) { fire.forEach(texture=>texture.dispose()); return; }
        effects.fireFrames = fire.map(map => {
          map.colorSpace = THREE.SRGBColorSpace;
          this.textures.push(map);
          return this.material(new THREE.MeshBasicMaterial({ map, transparent:true, alphaTest:.08, side:THREE.DoubleSide, forceSinglePass:true }));
        });
      }
      effects.sisterBoomerang = spriteMaterial('sister-boomerang');
      this.skillEffects = new SkillEffects(this.scene,this.planeGeometry,effects,this.isReducedMotion);
      this.houseMaterial=spriteMaterial('street-house');this.houseMaterial.opacity=0.6;
      this.windmillMaterial=spriteMaterial('windmill-tall');this.windmillMaterial.opacity=0.65;
      this.awningMaterial=spriteMaterial('platform-awning');
      this.islandMaterial=spriteMaterial('island-lighthouse'); this.castleMaterial=spriteMaterial('castle-cutaway');
      this.castleMaterial.opacity=0.48; this.treeMaterial.opacity=0.75;
      this.platformMaterials=Object.fromEntries(['raft','ice','gear','conveyor'].map(kind=>[kind,spriteMaterial(`platform-${kind}`)]));
      for (const [kind,bounds] of Object.entries(PLATFORM_CROPS)) {const texture=this.platformMaterials[kind].map;texture.offset.y=1-bounds[1];texture.repeat.y=bounds[1]-bounds[0];}
      this.characterMaterials = Object.fromEntries(Object.entries(CHARACTERS).map(([id,c]) => [id, { standing: spriteMaterial(c.image), attack: spriteMaterial(c.attack) }]));
      this.traversalMaterials = Object.fromEntries(poseNames.map(name => [name, spriteMaterial(name)]));
      this.flowerMaterial = effects.flower; this.rainbowMaterial = spriteMaterial('collectible-rainbow');
      this.liftMaterial = spriteMaterial('lift-leaf'); this.springMaterial = spriteMaterial('spring-flower');
      this.bridgeMaterial = spriteMaterial('bridge-rope'); this.flagMaterial = spriteMaterial('checkpoint-flag');
      this.enemyMaterials = Object.fromEntries(Object.entries(MONSTERS).map(([kind, monster]) => [kind, spriteMaterial(monster.image)]));
      this.bossMaterials = Object.fromEntries(this.world.enemies.filter(e=>e.isBoss && e.image).map(e=>[e.image,spriteMaterial(e.image)]));
      // 几何小怪的弹丸图形与首领技能一起登记，敌弹渲染时按 shot.image 取材质。
      this.enemyShotMaterials=Object.fromEntries([...new Set([...this.world.enemies.flatMap(e=>(e.skills || []).map(skill=>skill.image)), ...Object.values(MONSTERS).flatMap(m => m.shot ? [m.shot] : [])])].map(name=>[name,spriteMaterial(name)]));
      this.lifeMaterial = spriteMaterial('life-potion');this.medkitMaterial=spriteMaterial(this.world.course ? 'collectible-heart' : 'supply-medkit');
      this.pieceMaterial = this.material(new THREE.MeshBasicMaterial({ map: this.paintingTexture || textureFor('new-drawing-flowers'), side: THREE.DoubleSide }));
      this.balloonMaterial = spriteMaterial('hot-air-balloon');
      this.bossGateMaterial=spriteMaterial('boss-gate');this.bossChestMaterial=spriteMaterial('boss-chest');
      this.trapMaterials = {pendulum:spriteMaterial('trap-pendulum'),thorns:spriteMaterial('trap-thorns'),steam:spriteMaterial('trap-steam'),icicle:spriteMaterial('monster-icicle')};
      if (this.world.hazards.some(h=>h.kind==='geyser')) this.trapMaterials.geyser=trailMaterial(this,'water-geyser');
      this.terrainMaterials = Object.fromEntries(['bank','cookie','rock','blocks'].map(kind=>[kind,spriteMaterial(`terrain-${kind}`)]));
      this.terrainMaterials.cloud = spriteMaterial('platform-cloud');
      if (isDesert) this.terrainMaterials.sand = spriteMaterial('terrain-sand');
      if (isDesert) this.terrainMaterials['cave-stone'] = spriteMaterial('desert-cave-ledge');
      for (const [kind,bounds] of Object.entries(TERRAIN_CROPS)) {
        const texture=this.terrainMaterials[kind].map,w=texture.image.width,h=texture.image.height;
        texture.offset.set(bounds[0]/w,1-bounds[3]/h);texture.repeat.set((bounds[2]-bounds[0])/w,(bounds[3]-bounds[1])/h);
      }
      // 不动的障碍：刺丛用整张刺的画，积木堆从积木地面上裁一截。
      const pile=textureFor('terrain-blocks').clone();
      pile.repeat.x=540/pile.image.width;this.textures.push(pile);
      this.blockMaterials={thorns:this.trapMaterials.thorns,blocks:this.material(new THREE.MeshBasicMaterial({map:pile,transparent:true,alphaTest:.08}))};
      this.newTowerMaterial = spriteMaterial('new-drawing-tower'); this.newFlowersMaterial = spriteMaterial('new-drawing-flowers');
      const background = textureFor(landscape);
      const gardenMaterial = this.material(new THREE.MeshBasicMaterial({ map: background, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: landscape === this.level.image ? 0.55 : 1 }));
      if (this.world.field==='beach') { gardenMaterial.color.set('#fff1d2'); gardenMaterial.opacity=.38; }
      this.backdrops = [0].map(() => {
        const mesh = new THREE.Mesh(this.planeGeometry, gardenMaterial);
        mesh.scale.set(44, 44 * background.image.height / background.image.width, 1); mesh.position.set(0, 6, this.world.valley ? -5 : -18);
        this.scene.add(mesh); return mesh;
      });
      this.playerViews = this.players.map(() => {
        const mesh = new THREE.Mesh(this.planeGeometry, this.characterMaterials[this.survival.character].standing);
        const size = CHARACTERS[this.survival.character].height; mesh.scale.set(size, size, 1);
        this.scene.add(mesh); return mesh;
      });
      this.talentView = this.sprite(this.flowerMaterial, 0, 0, 3, 3, 1); this.talentView.visible = false;
      if (this.world.course) this.courseView = courseView(this);
      if (this.world.course) {
        ensurePaintedPlayer(this.world, this.players[0]);
        this.paintedView = mountPaintedView(this);
        syncPaintedCourse(this.world, this.players[0]);
        this.applyPaintedCamera();
      }
      if (this.world.course) this.updateThrow = familyThrowView(this);
      this.buildWorld();
      this.traversalViews = new TraversalViews(this);
      // 门牌用本地手写字体画，先等字体就绪；等不到就用系统楷体。
      try { await document.fonts.load('40px GardenHand'); } catch { /* 字体没装好不影响游玩。 */ }
      if (this.isDisposed) return;
      this.roomViews = new RoomViews(this);
      this.isReady = true; this.callbacks.onReady();
      const room = currentRoom(this.world, this.roomState);
      const cave = caveForPlayer(room, this.players[0]);
      this.publish(this.world.course?.blurb || (this.world.field && room.stops.length ? fieldHint(this.world,this.roomState,this.players[0],this.elapsed) : this.world.expedition && room.goals?.length ? storyHint(room,this.roomState.story) : this.world.valley ? valleyHint(this.world, this.roomState, this.players[0]) : this.world.forest ? forestHint(this.world, this.roomState.forest, this.players[0]) : cave?.name ? `继续探索${cave.name}` : cave ? '走到神灯下，向上出洞' : room.traversal?.name ? room.traversal.hint : '清完一间房，跳到发光的门上。'));
    } catch (error) {
      if (!this.isDisposed) this.callbacks.onError('彩笔素材还没准备好。请检查文件是否完整，再试一次。');
      console.error('花园素材加载失败', error);
    }
  }
  material(material) { this.resources.push(material); return material; }
  sprite(material, x, y, width, height, z = 0.35) {
    const mesh = new THREE.Mesh(this.planeGeometry, material);
    mesh.scale.set(width, height, 1); mesh.position.set(x, y, z); this.scene.add(mesh); return mesh;
  }
  buildWorld() {
    const continuousDecks = new Map();
    // 下层落脚面稍靠前；每块贴图有固定深度，镜头移动时不再争抢像素。
    const surfaceDepths=new Map([...this.platforms].sort((a,b)=>b.y-a.y||a.id-b.id).map((p,index)=>[p.id,.15+.15*index/(this.platforms.length+1)]));
    // 正下方两层以内还有落脚面的平台，贴图画薄一点，给下面站着的人和怪留出空。
    const hasFloorBelow=platform=>this.platforms.some(other=>other.id!==platform.id&&other.skin!=='sunlight'&&!other.isMoving&&other.y<platform.y-.01&&platform.y-other.y<LAYER*2-.2&&Math.min(platform.x+platform.width/2,other.x+other.width/2)-Math.max(platform.x-platform.width/2,other.x-other.width/2)>0);
    for (const platform of this.platforms) {
      const group = new THREE.Group(); group.position.set(platform.x, platform.y, 0);
      if (this.courseView) {
        this.courseView.deck(group, platform);
      } else if (platform.skin === 'sunlight') {
        addSunlightDeck(this, group, platform);
      } else if (platform.skin === 'safety-net') {
        this.storyDecks ||= {};
        const mat = this.storyDecks['clock-safety-net'] ||= this.spriteMaterial('clock-safety-net');
        (this.netViews ??= []).push(addNetView(this, group, platform, mat));
      } else if (platform.handLength || (this.world.expedition && this.level.id==='snow' && platform.isIce)) {
        const hand=!!platform.handLength;
        const art=hand?'clock-orange-hand':'snow-crayon-bank';
        this.storyDecks ||= {};
        const mat=this.storyDecks[art] ||= this.spriteMaterial(art);
        const mesh=new THREE.Mesh(this.planeGeometry,mat);
        const width=hand?platform.handLength*1.11:platform.snowDepth?Math.hypot(platform.width,platform.width*platform.slope)+.32:platform.width;
        const height=hand?width*.15:platform.snowDepth || Math.min(2.2,width*.23);
        mesh.scale.set(width,height,1);
        mesh.position.set(hand?-platform.handLength*.045:0,hand?-height*.26:-height*.44,.3);
        group.add(mesh);
      } else if (this.waterMaterials?.[platform.skin]) {
        const deck = new THREE.Mesh(this.planeGeometry, this.waterMaterials[platform.skin]);
        const height = platform.skin === 'bank' ? Math.min(7, platform.width * .42) : platform.skin === 'water-treadle' ? .36 : platform.skin === 'water-lily' ? 1.15 : 1.35;
        deck.scale.set(platform.width, height, 1);
        deck.position.set(0, (platform.skin === 'bank' ? -.47 : -.37) * height, .3);
        group.add(deck);
      } else if (platform.isMoving) {
        const material=this.platformMaterials[platform.skin] || (['windmill','balloon'].includes(platform.skin)?this.platformMaterials.gear:this.liftMaterial);
        const leaf = new THREE.Mesh(this.planeGeometry, material);
        leaf.scale.set(platform.width + 0.25, 1.15, 1); leaf.position.set(0, -0.48, 0.2); group.add(leaf);
        if(platform.skin==='balloon') for(const x of [-1.4,1.4]) {const balloon=new THREE.Mesh(this.planeGeometry,this.collectibleMaterials.balloon);balloon.scale.set(1.5,2.7,1);balloon.position.set(x,1.3,-0.3);group.add(balloon);}
        const rail = new THREE.Mesh(this.boxGeometry, this.grassMaterial);
        rail.scale.set(platform.axis === 'x' ? platform.travel : 0.07, platform.axis === 'y' ? platform.travel : 0.07, 0.07); rail.position.set(platform.x + (platform.axis === 'x' ? platform.travel / 2 : 0), platform.y + (platform.axis === 'y' ? platform.travel / 2 : 0), -0.5); this.scene.add(rail);
      } else if (platform.skin==='awning') {
        const deck=new THREE.Mesh(this.planeGeometry,this.awningMaterial);deck.scale.set(platform.width,1.4,1);deck.position.set(0,-0.6,0.3);group.add(deck);
      } else if (platform.isIce || platform.conveyor) {
        const deck = new THREE.Mesh(this.planeGeometry,this.platformMaterials[platform.isIce?'ice':'conveyor']);
        deck.scale.set(platform.width,1.2,1);deck.position.set(0,-0.5,0.3);group.add(deck);
      } else if (platform.isBridge) {
        const bridge = new THREE.Mesh(this.planeGeometry, this.bridgeMaterial);
        const height = platform.width * this.bridgeMaterial.map.image.height / this.bridgeMaterial.map.image.width;
        bridge.scale.set(platform.width, height, 1); bridge.position.set(0, height * 0.38, 0.3); group.add(bridge);
      } else {
        const material = platform.skin === 'leaf' ? this.liftMaterial : platform.skin === 'roof' ? this.awningMaterial : platform.skin === 'plank' ? this.platformMaterials.raft : platform.skin === 'ice' ? this.platformMaterials.ice : this.terrainMaterials[platform.skin] || this.terrainMaterials[platform.skin === 'root' ? 'bank' : platform.skin === 'blocks' ? 'rock' : 'bank'];
        const ratio=material.map.image.height*material.map.repeat.y/(material.map.image.width*material.map.repeat.x);
        // 宽地面横向拼接，不把一整张贴图撑高后盖住地下路。
        const maxHeight=hasFloorBelow(platform)?THIN_ART:platform.skin==='roof'?1.4:platform.skin==='leaf'?1.15:1.8;
        const count=Math.max(1,Math.ceil(platform.width*ratio/maxHeight)),width=platform.width/count,height=width*ratio;
        if ((this.world.forest || this.world.valley || this.world.field) && count > 1) {
          const leaf = platform.skin === 'leaf';
          if (!leaf && !continuousDecks.has(count)) {
            const geometry = continuousTerrainGeometry(count);
            continuousDecks.set(count, geometry);
            this.resources.push(geometry);
          }
          const deck = new THREE.Mesh(leaf ? this.planeGeometry : continuousDecks.get(count), material);
          const deckHeight = leaf ? maxHeight : height;
          deck.scale.set(platform.width, deckHeight, 1);
          deck.position.set(0, -deckHeight / 2, .3);
          group.add(deck);
        } else {
          for (let index = 0; index < count; index++) {
            const tile = new THREE.Mesh(this.planeGeometry, material);
            tile.scale.set(width, height, 1);
            tile.position.set(-platform.width / 2 + (index + .5) * width, -height / 2, .3);
            group.add(tile);
          }
        }
      }
      group.visible = platform.isEnabled !== false;
      const bias = surfaceDepths.get(platform.id);
      if (this.world.course) {
        // 斜向台面自己排了前后层次，这里只把整块略微错开，避免上下层抢同一个深度。
        for (const mesh of group.children) if (mesh.position.z >= 0) mesh.position.z += bias * 0.2;
      } else {
        for (const mesh of group.children) if (mesh.position.z >= 0) mesh.position.z = bias;
      }
      this.scene.add(group); this.platformViews.set(platform.id, group);
      if ((platform.isCheckpoint && !platform.isFinish) || (this.world.course && platform.isFinish)) {
        const big = !!(this.world.course && platform.isFinish);
        const x = big ? platform.x : platform.x - platform.width / 2 + 1;
        const flagY = platform.y + (big ? 2.1 : 1.15);
        const flag = this.sprite(this.flagMaterial, x, flagY, big ? 2.8 : 1.4, big ? 4.2 : 2.2, this.world.course ? 0.5 : -0.4);
        if (this.world.course) (this.courseMarkers ??= []).push({ mesh: flag, platformId: platform.id, x, y: flagY, z: platform.z || 0, bias: 0.9 });
      }
    }
    for (const h of this.world.hazards || []) {
      const group=new THREE.Group();group.position.set(h.x,h.y+(h.kind==='pendulum'?h.length+1:0),0.5);
      const height=h.kind==='pendulum'?h.length+1:h.kind==='block'?1.3:h.kind==='thorns'?1.35:h.kind==='icicle'?ICICLE_SIZE.height:2.8;
      const width=h.kind==='pendulum'?height/2:h.kind==='block'?1.9:h.kind==='icicle'?ICICLE_SIZE.width:2.4;
      const mesh=new THREE.Mesh(this.planeGeometry,this.material((h.kind==='block'?this.blockMaterials[h.skin]:this.trapMaterials[h.kind]).clone()));
      mesh.scale.set(width,height,1);mesh.position.y=h.kind==='pendulum'?-height*.45:height/2;
      group.add(mesh);this.scene.add(group);
      const exhaust=['steam','geyser'].includes(h.kind) ? airParticles(this,h.kind==='steam'?'vapor':'spray',h.x,h.y+.22,.56) : null;
      this.hazardViews.set(h.id,{group,mesh,exhaust});
    }
    for (const supply of this.world.supplies || []) {
      const isBalloon = supply.kind === 'hotAirBalloon';
      const material = supply.kind === 'piece' ? this.pieceMaterial : isBalloon ? this.balloonMaterial : supply.kind === 'medkit' ? this.medkitMaterial : this.lifeMaterial;
      this.supplyViews.set(supply.id, this.sprite(material, supply.x, supply.y, isBalloon ? 1.8 : supply.kind === 'life' ? .9 : 1.3, isBalloon ? 2.7 : supply.kind === 'piece' ? 1 : 1.25));
    }
    for (const treasure of this.world.treasures) {
      const kind = this.collectibleKinds[treasure.id - 1], item = COLLECTIBLES[kind];
      const mesh = this.sprite(this.collectibleMaterials[kind], treasure.x, treasure.y, item.size * 0.78, item.size * 0.78);
      this.courseView?.addTreasureSparkles(mesh);
      const platform = this.platforms[treasure.platformId];
      this.treasureViews.set(treasure.id, { mesh, kind, isCollected: false, growingPlatform: platform?.channel || platform?.needsMark || platform?.fieldGate ? platform : null });
    }
    for (const enemy of this.world.enemies) {
      this.enemyViews.set(enemy.id, this.sprite(this.material((this.bossMaterials[enemy.image] || this.enemyMaterials[enemy.kind]).clone()), enemy.x, enemy.y + enemy.height / 2, 1.4, enemy.height, 0.5));
      this.enemyMarkers.set(enemy.id, [this.sprite(this.starMaterial,enemy.x-0.25,enemy.y+2,0.35,0.35),this.sprite(this.starMaterial,enemy.x+0.25,enemy.y+2,0.35,0.35)]);
    }
    this.springViews = new Map();
    for (const spring of this.world.springs) {
      const material = this.world.forest ? this.collectibleMaterials.mushroom : this.springMaterial;
      this.springViews.set(spring,this.sprite(material, spring.x, spring.y + .42, 2.1, 1.45, .35));
    }
    for (const sw of this.world.switches) this.switchViews.set(sw.id,this.sprite(this.material(this.starMaterial.clone()),sw.x,sw.y+0.18,1.1,0.55,0.8));
    for (const d of this.world.decorations) {
      if(this.level.id==='family') this.sprite(this.houseMaterial,d.x,d.y+7,14*654/1024,14,-3);
      if(this.level.id==='meadow') this.sprite(this.windmillMaterial,d.x,d.y+10,15,20,-3);
      if(this.level.id==='forest') {const height=Math.max(30,d.height);this.sprite(this.treeMaterial,d.x,d.y+height/2,height*2/3,height,-3);}
      if(this.level.id==='sweet') {const size=Math.max(24,d.height);this.sprite(this.castleMaterial,d.x,d.y+size/2,size,size,-3);}
      if(this.level.id==='beach') {const height=Math.max(16,d.height);this.sprite(this.islandMaterial,d.x,d.y+2,height*4/3,height,-3);}
    }
    if (this.courseView) return;
    for (const zone of this.world.zones) {
      const p = this.platforms[zone.startId];
      this.sprite(this.newFlowersMaterial, p.x + 3, p.y + 0.6, 2.4, 1.8, -0.4);
    }
    if (!this.world.forest && !this.world.valley && !this.world.expedition) this.sprite(this.newTowerMaterial, 5, this.world.start.y + 2.2, 2.2, 4.4, -2);
    const tower = this.world.finish;
    if (!this.world.forest && !this.world.expedition) this.sprite(this.newTowerMaterial, tower.x + 4, tower.y + 5, 4, 10, -1.5);
    if (!this.world.course) for(const arena of this.world.bossArenas || []) { const exit=this.platforms[arena.exitId];this.sprite(this.bossGateMaterial,exit.x+1,exit.y+2,4,4,-.3);this.sprite(this.bossChestMaterial,exit.x-2,exit.y+.8,2.4,1.8,.6); }
  }
  renderScene() {
    if (this.courseLens && this.frameView) this.courseLens.render(this.renderer, this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }
  screenPoint(point) {
    point.project(this.camera);
    return this.frameView ? this.frameView.project(point) : point;
  }
  copyPauseFrame(canvas) {
    const source = this.renderer.domElement;
    const player = this.screenPoint(this.playerViews[0].position.clone());
    const width = Math.min(source.width, source.height * 4 / 3) * .86;
    const height = width * 3 / 4;
    const x = THREE.MathUtils.clamp((player.x + 1) * source.width / 2 - width * .45, 0, source.width - width);
    const y = THREE.MathUtils.clamp((1 - player.y) * source.height / 2 - height * .68, 0, source.height - height);
    canvas.width = Math.min(1400, Math.round(width));
    canvas.height = Math.round(canvas.width * 3 / 4);
    // WebGL 的默认帧缓冲在呈现后会清空，绘制与拷贝要在同一帧内完成。
    this.renderScene();
    canvas.getContext('2d').drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);
  }
  resize() {
    const width = this.host.clientWidth, height = this.host.clientHeight;
    if (!width || !height) return;
    if (this.world?.course) this.renderer.setPixelRatio?.(this.coursePixelRatio());
    this.renderer.setSize(width, height);
    const aspect = width / height;
    this.frameView = null;
    const halfHeight = this.world.expedition ? ({family:14.8,snow:12.5}[this.level.id] || 9) : 9;
    const halfWidth = this.frameView?.right ?? Math.max(12, halfHeight * aspect);
    this.camera.left = -halfWidth; this.camera.right = halfWidth;
    this.camera.top = halfWidth / aspect; this.camera.bottom = -halfWidth / aspect; this.camera.updateProjectionMatrix();
    if (this.world.course) this.applyPaintedCamera();
    else if (!this.isReady) this.cameraX = Math.min(16, halfWidth - 4);
  }
  keyDown(event) {
    if (this.world?.course && (event.code === SWITCH_KEY.code || event.code === 'KeyK')) return;
    this.heldKeys.add(event.code);
    // 换武器随时可用：暂停或弹窗里按 Q 一样能换，不用进搭配页。
    if (event.code === SWITCH_KEY.code) {
      event.preventDefault();
      if (!event.repeat) this.switchWeapon(1);
      return;
    }
    if (this.isPaused || event.repeat && !this.keys.has(event.code)) return;
    if (HANDLED_KEYS.includes(event.code)) event.preventDefault();
    if (event.code === 'Escape' || event.code === 'KeyP') { if (!event.repeat) this.requestPause(); return; }
    if (!this.keys.has(event.code)) {
      this.attackPresses.add(event.code);
      // 站在摊位前，“上”用来买东西，不跳。门是跳上去就进。
      const player = this.players[0];
      const isFlying = !!this.adventure.effects?.hotAirBalloon;
      if (!this.world?.course && (event.code === 'KeyL' || (isFlying ? event.code === 'Space' : ['KeyW', 'ArrowUp'].includes(event.code)) && this.canInteract())) this.isInteracting = true;
      else if (this.world?.course ? event.code === 'Space' : (event.code === 'Space' || !player.grip && !player.launch?.isDrop && (event.code === 'KeyW' || this.players.length === 1 && event.code === 'ArrowUp'))) this.jumps[0] = true;
    }
    this.keys.add(event.code);
  }
  setTouch(action, isPressed) {
    if (this.world?.course && !['left','right','jump','drop','attack','up','use'].includes(action)) return;
    if(!isPressed)this.heldKeys?.delete(`touch:${action}`);
    if (this.isPaused) return;
    if(isPressed)this.heldKeys?.add(`touch:${action}`);
    // 新跳台的「藏」只记按下和松开，不走旧互动，也不放出技能。
    if (this.world?.course && action === 'use') {
      if (isPressed) this.touch.add('use');
      else this.touch.delete('use');
      return;
    }
    if (isPressed && action === 'enter') { this.isInteracting = true; return; }
    if (isPressed && action === 'use') { this.isInteracting = true; return; }
    if (isPressed && action === 'switch') { this.switchWeapon(1); return; }
    if (isPressed) {
      if (!this.touch.has(action)) this.attackPresses.add(action);
      const player = this.players[0];
      if (!this.touch.has(action) && (action === 'jump' || !this.world?.course && action === 'drop' && player.ground?.skin !== 'sunlight' && !player.grip && !climbEntryAt(currentRoom(this.world, this.roomState).traversal, player))) this.jumps[0] = true;
      this.touch.add(action);
    }
    else this.touch.delete(action);
  }
  setGamepadInput(input) {
    if (this.isPaused) return;
    // LB 在手柄状态里是 previous。新跳台要先把它收成 use，肩键才不会去换武器。
    let actions = input?.actions || new Set();
    if (this.world?.course) {
      actions = new Set();
      for (const id of input?.actions || []) {
        if (id === 'previous') actions.add('use');
        else if (['left', 'right', 'up', 'down'].includes(id) || padPlayIntent(id)) actions.add(id);
      }
    }
    for (const { action } of ATTACK_KEYS) {
      const padAction = action === 'use' ? 'back' : action;
      if (actions.has(padAction) && !this.gamepad.has(padAction)) this.attackPresses.add(action);

    }
    // 肩键换武器：RB 下一把，LB 上一把；B 键互动。
    if (actions.has('next') && !this.gamepad.has('next')) this.switchWeapon(1);
    if (actions.has('previous') && !this.gamepad.has('previous')) this.switchWeapon(-1);
    if (actions.has('back') && !this.gamepad.has('back')) this.isInteracting = true;
    if (actions.has('confirm') && !this.gamepad.has('jump')) this.jumps[0] = true;
    const isFlying = !!this.adventure?.effects?.hotAirBalloon;
    if (actions.has(isFlying ? 'confirm' : 'up') && !this.gamepad.has(isFlying ? 'jump' : 'up') && this.canInteract()) this.isInteracting = true;
    this.gamepad = new Set([...actions].map(action => action === 'confirm' ? 'jump' : action === 'down' ? 'drop' : action));
    this.gamepadDirection = input?.direction || 0;
    const stick = input?.vertical || 0;
    this.gamepadVertical = this.world?.course ? (stick || Number(actions.has('up')) - Number(actions.has('down'))) : (input?.vertical ?? Number(actions.has('up')) - Number(actions.has('down')));
  }
  releaseGamepad() { this.gamepad?.clear(); this.gamepadDirection = 0; this.gamepadVertical = 0; }
  hasControl(action) { return this.touch.has(action) || this.gamepad?.has(action); }
  clearInput() { this.releaseGamepad(); this.keys.clear(); this.touch.clear(); this.jumps = [false, false]; this.isInteracting = false; this.attackPresses = new Set(); this.courseUseHeld = false; }
  pause(isPaused) { if (!isPaused && (this.survival.phase !== 'alive'||this.combatLoot?.pendingId!=null)) return; this.isPaused = isPaused; if(isPaused)this.callbacks.onSound('pause'); this.clearInput(); this.accumulator = 0; }
  requestPause() { if (!this.isPaused) { this.pause(true); this.callbacks.onPause(); } }
  returnToSafety() {
    if (this.isPaused || this.survival.phase !== 'alive') return;
    this.hurt(true);
  }
  selectCharacter(id) {
    if (!CHARACTERS[id] || !this.isPaused || this.elapsed > 0) return false;
    this.players[0].character = id;
    const state = newSurvival(id);
    this.survival = this.world?.course ? courseSurvival(state) : state;
    this.publish();
    return true;
  }
  configureStarter(build, difficulty, locked) {
    if (this.world?.course) return false;
    if(!this.isPaused||this.elapsed>0||this.isCompleted)return false;
    const adventure=starterAdventure(this.seed,build);
    if(!adventure)return false;
    this.adventure=adventure;this.applyRoomRules(difficulty,locked);this.players.forEach(p=>{p.weaponShots={};});this.publish();return true;
  }
  // 游玩中打开技能选择面板：打开时暂停，孩子选完就回游戏。
  openSkillPicker() {
    if (this.world?.course) return false;
    if (this.isPaused || this.survival.phase !== 'alive' || this.journey.pending || (this.combatLoot && this.combatLoot.pendingId !== null)) return false;
    this.pause(true);
    this.callbacks.onSkillPicker?.();
    return true;
  }
  // 选中一个技能，它就是接下来按 K 放的技能，一直有效。
  selectSkill(id) {
    if (this.world?.course) return false;
    const option = skillOptions(this.adventure).find(item => item.id === id);
    if (!option || !pickSkill(this.adventure, id)) return false;
    this.callbacks.onSound?.('skill');
    this.publish('换上了' + option.name + '！');
    return true;
  }
  // 游玩中随时换武器：按一下换到下一把（循环），不进菜单、不用暂停。

  switchWeapon(direction = 1) {
    if (this.world?.course) return false;
    if (this.survival.phase !== 'alive' || this.isCompleted) return false;
    const id = switchWeapon(this.adventure, direction);
    if (!id) return false;
    this.callbacks.onSound?.('skill');
    this.publish(`换上了${WEAPONS[id].name}！`);
    return true;
  }
  openLifeLoot(enemyId) {
    if(this.isPaused||this.isCompleted||this.survival.phase!=='alive'||this.journey.pending||nearbyLoot(this.combatLoot,this.world,this.players[0])?.enemyId!==enemyId)return false;
    this.combatLoot.pendingId=enemyId;this.pause(true);this.publish();this.callbacks.onLifeLoot?.();return true;
  }
  updateLifeLoot() {
    if(this.isPaused||this.isCompleted||this.survival.phase!=='alive'||this.journey?.pending)return false;
    const player=this.players[0];
    for(const drop of this.combatLoot?.drops || [])if(drop.isDeferred) {
      const point=lootPosition(this.world,drop);
      if(Math.hypot(point.x-player.x,point.y-player.y-1)>=3.5)delete drop.isDeferred;
    }
    const drop=nearbyLoot(this.combatLoot,this.world,player);
    return drop?this.openLifeLoot(drop.enemyId):false;
  }
  chooseLifeLoot(enemyId,id) {
    if(!this.isPaused||!chooseLifeLoot(this.combatLoot,this.adventure,this.survival,enemyId,id))return false;
    this.skillEffects.burst(this.players[0].x,this.players[0].y+1,this.elapsed,true);
    this.callbacks.onSound('skill');this.publish(`已领取${LIFE_CHOICES[id].name}！`);return true;
  }
  leaveLifeLoot(enemyId) {
    if(!this.isPaused||this.combatLoot.pendingId!==enemyId)return false;
    this.combatLoot.drops.find(drop=>drop.enemyId===enemyId).isDeferred=true;
    this.combatLoot.pendingId=null;this.publish();return true;
  }
  applyRoomRules(difficulty, locked) {
    this.adventure.ruleset = 9;
    this.adventure.difficulty ||= DIFFICULTIES[difficulty] ? difficulty : DEFAULT_DIFFICULTY;
    if (locked) this.adventure.locked = [...locked];
    this.difficulty = difficultyOf(this.adventure.difficulty);
    applyCycleHealth(this.world, this.adventure.cycle);
    this.world.warningBonus = this.difficulty.warning;
    // 轻松档小怪的节拍放慢一成半，出手前的预告跟着变长。
    for (const enemy of this.world.enemies) if (!enemy.isBoss) { enemy.basePeriod ??= enemy.period; enemy.period = enemy.basePeriod * (this.difficulty.warning ? 1.15 : 1); }
  }
  roomBounds() {
    const room = currentRoom(this.world, this.roomState);
    const player = this.players[0];
    const activeCave = caveForPlayer(room, player);
    if (activeCave) return { minX: activeCave.left, maxX: activeCave.right, minY: activeCave.floorY - 4 };
    const cave = room.traversal?.cave;
    const barrier = encounterBarrier(this.world, this.roomState, this.difficulty.isExtraWave);
    // 每间房有自己的掉落线：最低的平台再往下 6。
    const bounds = { minX: room.left + 0.3, maxX: barrier ? barrier.x - 1 : room.right - 0.3, minY: room.fallY };
    if (this.world.course) bounds.minY = Math.max(room.fallY, player.safe.y - 14);
    if (cave?.ridgeX !== undefined) {
      if (player.x < cave.ridgeX) bounds.maxX = Math.min(bounds.maxX, cave.ridgeX - 1.35);
      else bounds.minX = cave.ridgeX + 1.35;
    }
    for (const ridge of room.traversal?.ridges || []) {
      if (player.x <= ridge.x + .1 && player.y < ridge.y) bounds.maxX = Math.min(bounds.maxX, ridge.x);
    }
    return bounds;
  }
  canInteract() {
    if (this.world.course) return false;
    const player = this.players[0];
    return !!(stallAt(this.world, this.roomState, player) || caveMouthAt(currentRoom(this.world, this.roomState), player) || boardAt(this.world, player));
  }
  cameraTarget() {
    if (this.world.course) {
      const player = this.players[0];
      const id = this.survival.character;
      const scale = CHARACTERS[id].height * COURSE_PLAYER_SCALE / 627;
      return { x: player.x, y: player.y + bodyCenter(id) * scale + (player.z || 0) * OBLIQUE };
    }
    const averageX = this.players.reduce((sum, player) => sum + player.x, 0) / this.players.length;
    const boss=currentBoss(this.world);
    if (boss) {
      const a = this.world.bossArenas[boss.arenaId];
      const x = a.layout === 'snow' ? Math.max(a.left+8, Math.min(a.right-6, averageX+5)) : (a.left+a.right)/2;
      return { x, y: a.y + (a.cameraHeight ?? 4.5) };
    }
    const averageY = this.players.reduce((sum, player) => sum + player.y, 0) / this.players.length;
    const room = currentRoom(this.world, this.roomState);
    const cave = caveForPlayer(room, this.players[0]);
    if (cave) {
      const { left, right, floorY } = cave;
      const reach = this.camera.right * .72;
      return { x: right - left < reach * 2 ? (left + right) / 2 : Math.max(left + reach, Math.min(right - reach, averageX)), y: Math.max(floorY, averageY) + 2.3 };
    }
    // 一镜到底：镜头跟角色，边界用整张地图。
    if (this.world.continuous) {
      const pad = this.camera.right - 2;
      const min = (this.world.minX ?? room.left) + pad;
      const max = (this.world.maxX ?? room.right) - pad;
      const x = min > max ? (min + max) / 2 : Math.max(min, Math.min(max, averageX + Math.min(5, this.camera.right * 0.25)));
      const lift = room.look === 'up' ? 5 : room.look === 'down' ? 0.5 : 3.6;
      return { x, y: averageY + (this.journey.pending ? -4 : lift) };
    }
    // 旧式：镜头锁在当前房间里。
    const min = room.left + this.camera.right - 3, max = room.right - this.camera.right + 3;
    if (this.world.valley && room.id === 0) {
      const lookAhead = Math.min(7, this.camera.right * .38);
      const facing = this.world.valley.layout === 'aqueduct' && averageY > 10 ? -1 : 1;
      return { x: Math.max(min, Math.min(max, averageX + facing * lookAhead)), y: averageY + 1 };
    }
    if (this.world.expedition && this.level.id==='snow' && room.runs?.length) {
      return {x:Math.max(min,Math.min(max,averageX + Math.min(10,this.camera.right*.43))),y:averageY+2.4};
    }
    const x = min > max ? (room.left + room.right) / 2 : Math.max(min, Math.min(max, averageX + Math.min(5, this.camera.right * 0.25)));
    const isAscending = room.traversal?.ridges && averageX < room.traversal.practiceUntilX;
    const lift = isAscending ? 5.6 : room.look === 'up' ? 5 : room.look === 'down' ? 0.5 : 4;
    return { x, y: averageY + (this.journey.pending ? -4 : lift) };
  }
  coursePixelRatio() {
    const device = globalThis.window?.devicePixelRatio || 1;
    const width = this.host?.clientWidth || 1;
    const height = this.host?.clientHeight || 1;
    const fit = Math.sqrt((3840 * 2160) / Math.max(1, width * height));
    return Math.max(1, Math.min(2, device, fit));
  }
  applyPaintedCamera() {
    const player = this.players[0];
    const body = player?.painted;
    if (!body) return;
    const width = this.host?.clientWidth || 1280;
    const height = this.host?.clientHeight || 720;
    const halfH = (BOARD_H / PAINT_ZOOM) / 2 / BOARD_UNIT;
    const halfW = halfH * (width / height);
    const hop = Math.max(0, body.hop || 0);
    const bodyHeight = CHARACTERS[player.character || this.survival?.character || 'sister'].height * COURSE_PLAYER_SCALE;
    this.cameraX = player.x;
    this.cameraY = player.y - hop + bodyHeight * COURSE_BODY_MID + hop * COURSE_HOP_FOLLOW;
    // 六张图都从第一幅左侧出发，出口都在右侧。走近出口前逐渐恢复全图跟随。
    if (body.scene === 1 && body.u < 300) {
      const weight = 1 - THREE.MathUtils.smoothstep(body.u, 165, 300);
      const leftLimit = Math.min(halfW, BOARD_W / (2 * BOARD_UNIT));
      // 走回画边时要看得见整个人，脚下还得给按键提示留空。
      const margin = 16 / BOARD_UNIT;
      this.cameraX = Math.min(player.x + Math.max(0, halfW - margin), Math.max(this.cameraX, leftLimit));
      const y = THREE.MathUtils.clamp(this.cameraY, halfH, BOARD_H / BOARD_UNIT - halfH);
      const targetY = this.cameraY + (y - this.cameraY) * weight;
      this.cameraY = THREE.MathUtils.clamp(targetY, player.y + bodyHeight + margin - halfH, player.y + halfH - margin);
    }
    if (typeof this.camera.updateProjectionMatrix !== 'function') return;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(this.cameraX, this.cameraY, 30);
    this.camera.lookAt(this.cameraX, this.cameraY, 0);
  }
  updateCamera(delta) {
    if (this.world.course) {
      this.applyPaintedCamera();
      return;
    }
    const { x: targetX, y: targetY } = this.cameraTarget();
    const verticalRate = this.world.expedition && this.world.themeId === 'family' ? 2.8 : 4;
    this.cameraX = THREE.MathUtils.damp(this.cameraX, targetX, 4, delta);
    this.cameraY = THREE.MathUtils.damp(this.cameraY, targetY, verticalRate, delta);
    this.camera.position.set(this.cameraX + .6, this.cameraY + 3.3, 30); this.camera.lookAt(this.cameraX, this.cameraY, 0);
  }
  snapCamera() {
    if (this.world.course) {
      this.applyPaintedCamera();
      return;
    }
    const target = this.cameraTarget();
    this.cameraX = target.x; this.cameraY = target.y;
  }
  stepRooms(player, powers) {
    const state = this.roomState, world = this.world, room = currentRoom(world, state);
    if (world.field) {
      const stop = stepField(world,state,player,this.elapsed);
      if (stop) {
        this.callbacks.onSound(stop.sound || 'checkpoint');
        this.publish(stop.received || stop.label + ' ✓');
        this.callbacks.onLifeChange?.(this.snapshot());
      }
    }
    if (world.expedition) {
      const message=advanceStory(world,state,player,this.elapsed);
      if (message) {
        syncStory(world,state,this.elapsed);
        const marked = state.story.marks;
        const rang = room.stations?.some(s => s.icon === 'clock-golden-bell' && marked[s.key] === this.elapsed);
        const broke = room.runs?.some(b => marked[b.wall] === this.elapsed || b.secret && marked[b.secret] === this.elapsed);
        this.callbacks.onSound(rang ? 'tower-chime' : broke ? 'snow-crack' : 'checkpoint');
        this.publish(message);
        this.callbacks.onLifeChange?.(this.snapshot());
      }
    }
    if (world.valley && room.id === 0) {
      const channel = waterUnderfoot(world, state.water, player, this.elapsed);
      syncWaterRoutes(world, state.water, this.elapsed);
      if (channel) {
        this.callbacks.onSound('flower');
        this.publish(WATER_NOTICES[channel]);
        this.callbacks.onLifeChange?.(this.snapshot());
      }
    }
    if (world.forest) {
      const event = stepForestRescue(world, state.forest, player);
      if (event) {
        this.callbacks.onSound(event.sound);
        this.publish(event.message);
        this.callbacks.onLifeChange?.(this.snapshot());
      }
      const rewardId = 'nest:' + this.levelKey;
      if ((state.forest.crown === HOME || state.forest.roots === HOME) && !this.journey.claimed.includes(rewardId) && !this.journey.pending) {
        openRoomReward(this.adventure, this.journey, this.survival, rewardId, 'door-upgrade', 'nature', this.difficulty.rarityBonus);
        this.pause(true); this.publish(); this.callbacks.onReward?.();
        return;
      }
      const branch = player.safe?.isCave ? 'roots' : 'crown';
      const perch = world.platforms[world.forest.trails[branch].at(-1).platformId];
      const nearNest = !player.safe?.isCave && Math.hypot(player.x, player.y) < 10;
      if (state.forest[branch] < FOLLOWING && (nearNest || Math.hypot(player.x - perch.x, player.y - perch.y) < 18) && this.elapsed >= (this.nextOwlCall || 0)) {
        this.callbacks.onSound('owl-call'); this.nextOwlCall = this.elapsed + 8;
      }
    }
    for (const id of room.enemyIds) {
      const enemy = world.enemies[id - 1];
      if (enemy.trait !== 'shield' || enemy.isDefeated || enemy.isDormant) continue;
      // 带盾的精英：盾被打掉 6 秒后再长出来。
      if (enemy.hasShell) enemy.shellAt = undefined;
      else if ((enemy.shellAt ??= this.elapsed + 6) <= this.elapsed) enemy.hasShell = true;
    }
    for (const event of stepRoom(world, state, player, STEP, this.difficulty.isExtraWave)) {
      if (event.type === 'wave') {
        for (const enemy of world.enemies) if (enemy.roomId === room.id && enemy.wave === event.wave) this.skillEffects.burst(enemy.x, enemy.y + 1, this.elapsed, true);
        this.callbacks.onSound('boss-warning'); this.publish(`第 ${event.wave + 1} 波来了，一共 ${event.total} 波！`);
      }
      if (event.type === 'puzzle') {
        this.callbacks.onSound(event.isRight ? 'flower' : 'block');
        if (!event.isRight) this.publish(room.puzzle.kind === 'tiles' ? '顺序不对，从第一块重新踩。' : '这两张不一样，再找找。');
      }
      if (event.type === 'drop') this.takeDrop(event.kind, player);
      if (event.type === 'clear') this.clearRoom(room, event.stars, powers);
    }
    // 选卡的奖励晚一点点弹出来，让最后一只怪的效果放完；存档恢复后没领的也在这里补上。
    const rewardId = `room:${this.levelKey}:${room.id}`;
    const isChoiceWaiting = isRoomCleared(state) && !!DOOR_REWARDS[room.reward]?.isChoice && !this.journey.claimed.includes(rewardId);
    if (isChoiceWaiting && !this.journey.pending && this.elapsed >= this.rewardAt) {
      openRoomReward(this.adventure, this.journey, this.survival, rewardId, room.kind === 'elite' ? 'elite' : `door-${room.reward}`, 'power', this.difficulty.rarityBonus);
      this.pause(true); this.publish(); this.callbacks.onReward?.();
    }
    // 一镜到底：走到下一段就自动接上，不进门。
    const wasInteracting = this.isInteracting;
    this.isInteracting = false;
    if (!isChoiceWaiting && !this.journey.pending) {
      if (world.continuous) this.advanceContinuous(player);
      else {
        const door = doorAt(this.world, state, player);
        if (door) this.enterRoom(player, door);
      }
    }
    if (wasInteracting && !isChoiceWaiting) this.interact(player);
  }
  advanceContinuous(player) {
    const state = this.roomState, room = currentRoom(this.world, state);
    const next = this.world.rooms[state.roomId + 1];
    if (!next) return;
    const gap = next.left - room.right;
    const seamless = gap <= 8 && player.x >= next.left + 1.2;
    const atExit = player.isGrounded && room.exitPlatformIds?.includes(player.ground?.id)
      && player.x >= this.world.platforms[room.exitId].x - 1.2;
    if (!seamless && !atExit) return;
    // 战斗段要清完才能接下去；机关／故事段走到出口即可。
    if (['battle', 'elite'].includes(room.kind) && !isRoomCleared(state) && !seamless) return;
    if (seamless && ['battle', 'elite'].includes(room.kind) && !isRoomCleared(state) && player.x < room.right - 2) return;
    walkIntoRoom(this.world, state, next);
    this.checkpointId = next.startId;
    if (!seamless) {
      const start = this.platforms[next.startId];
      rescue(player, start, start.x - 2);
      player.recoveries--;
      player.protection = 1;
      this.snapCamera();
      this.callbacks.onSound('checkpoint');
    }
    if (next.kind === 'boss') {
      this.callbacks.onSound('boss-warning');
      this.publish(`${next.name}到了，打赢就能通关！`);
    }
    this.callbacks.onLifeChange?.(this.snapshot());
  }
  clearRoom(room, stars, powers) {
    this.rewardAt = this.elapsed + 0.7;
    const nature = setLevel(this.adventure, 'nature');
    if (nature) heal(this.survival, nature * 8);
    if (powers.wreath) resourcesFor(this.adventure).wreathShield = 1;
    this.callbacks.onAlbum?.({ type: 'stars', count: stars });
    if (room.kind === 'puzzle') this.callbacks.onAlbum?.({ type: 'chest' });
    if (room.kind === 'elite') this.callbacks.onAlbum?.({ type: 'elite', themeId: this.world.themeId });
    if (room.kind === 'boss') return;
    this.callbacks.onSound('checkpoint');
    this.skillEffects.burst(this.players[0].x, this.players[0].y + 1, this.elapsed, true);
    this.publish(this.world.continuous
      ? `这一段清干净了，拿到 ${stars} 颗星！继续往前走吧。`
      : (room.kind === 'shop' ? '小店到了，站到摊位前按上买东西。' : `这一间过关，拿到 ${stars} 颗星！门亮了，跳过去吧。`));
    this.callbacks.onLifeChange?.(this.snapshot());
  }
  takeDrop(kind, player) {
    if (kind === 'heart') this.publish(heal(this.survival, 100) ? '爱心回血 +100！' : '血是满的，爱心先收下啦。');
    if (kind === 'fragments') { resourcesFor(this.adventure).balance += 12; this.publish('捡到 12 片彩笔碎片！'); }
    if (kind === 'sticker') { this.callbacks.onAlbum?.({ type: 'gift' }); this.publish('拿到一张画册贴纸！'); }
    this.adventure.revision++;
    this.skillEffects.burst(player.x, player.y + 1, this.elapsed, true); this.callbacks.onSound('skill');
    this.callbacks.onLifeChange?.(this.snapshot());
  }
  enterRoom(player, door) {
    const room = enterDoor(this.world, this.roomState, door), start = this.platforms[room.startId];
    rescue(player, start, start.x - 2); player.recoveries--; player.protection = 1;
    this.waves = []; this.enemyShots = []; this.lure = undefined; this.checkpointId = start.id;
    this.snapCamera(); this.callbacks.onSound('checkpoint');
    this.publish(this.world.field && room.stops.length ? fieldHint(this.world,this.roomState,this.players[0],this.elapsed) : this.world.expedition && room.goals?.length ? storyHint(room,this.roomState.story) : this.world.valley ? valleyHint(this.world, this.roomState, player) : room.traversal?.name ? `${room.traversal.name}，${room.traversal.hint}` : `${ROOM_KINDS[room.kind].name}：${room.puzzle ? PUZZLES[room.puzzle.kind].hint : ROOM_KINDS[room.kind].hint}`);
    this.callbacks.onLifeChange?.(this.snapshot());
  }
  interact(player) {
    const state = this.roomState, door = doorAt(this.world, state, player), stall = stallAt(this.world, state, player);
    if (door) this.enterRoom(player, door);
    else if (stall) {
      const item = SHOP_ITEMS[stall.id];
      if (isStallSold(state, stall)) { this.publish('这个摊位卖完了。'); return; }
      const message = buyStall(this.adventure, this.survival, state, stall.id);
      if (!message) { this.callbacks.onSound('block'); this.publish(resourcesFor(this.adventure).balance < item.price ? `碎片不够，${item.name}要 ${item.price} 片。` : '现在用不上这个。'); return; }
      this.skillEffects.burst(player.x, player.y + 1, this.elapsed, true); this.callbacks.onSound('skill');
      this.publish(message); this.callbacks.onLifeChange?.(this.snapshot());
    } else if (boardAt(this.world, player)) {
      this.openPainting();
    } else {
      const mouth = caveMouthAt(currentRoom(this.world, state), player);
      if (mouth) beginCrawl(player, mouth);
    }
  }

  // 画板：站在板子前按“上”打开贴画面板，画片从打倒的小怪那里来。
  openPainting() {
    const state = ensurePainting(this.adventure, this.world.themeId);
    if (!state) return false;
    this.paintingOpen = true;
    this.pause(true);
    this.publish();
    this.callbacks.onPainting?.(this.paintingSnapshot());
    return true;
  }
  closePainting() {
    if (!this.paintingOpen) return false;
    this.paintingOpen = false;
    this.pause(false);
    this.publish();
    return true;
  }
  paintingSnapshot() {
    if (this.world.course) return null;
    const state = ensurePainting(this.adventure, this.world.themeId);
    const painting = paintingForTheme(this.world.themeId);
    if (!state || !painting) return null;
    const progress = paintingProgress(state);
    return {
      themeId: painting.id, title: painting.title, source: painting.source,
      holes: painting.holes.map(hole => ({ id: hole.id, kind: hole.kind, x: hole.x, y: hole.y, name: MONSTERS[hole.kind].name, image: MONSTERS[hole.kind].image, isFilled: !!state.placed[hole.id] })),
      pieces: pieceCounts(state),
      placed: progress.placed, total: progress.total, carrying: progress.carrying,
      isComplete: progress.placed === progress.total,
    };
  }
  // 2026-12-11：关卡画板已取消，不再指引画板方向。
  paintingGuide() { return null; }
  placePaintingPiece(holeId, selectedKind) {
    if (!this.paintingOpen) return { ok: false, reason: 'closed' };
    const state = ensurePainting(this.adventure, this.world.themeId);
    const painting = paintingForTheme(this.world.themeId);
    const hole = painting?.holes.find(item => item.id === holeId);
    if (!state || !hole) return { ok: false, reason: 'unknown' };
    if (state.placed[holeId]) return { ok: false, reason: 'filled' };
    // 手里选着别的画片时贴错了：画片弹回手里，不扣血也不丢。
    if (selectedKind && selectedKind !== hole.kind) return { ok: false, reason: 'mismatch', need: hole.kind, needName: MONSTERS[hole.kind].name };
    const result = placePiece(state, holeId);
    if (!result.ok) return result;
    this.adventure.revision++;
    this.callbacks.onSound('flower');
    this.skillEffects.burst(this.players[0].x, this.players[0].y + 1, this.elapsed, true);
    if (result.isComplete) this.finishPainting(painting.title);
    else this.publish(`贴上一片${result.name}画片！`);
    return result;
  }
  // 画上用不上的画片，换成彩笔碎片。
  convertPaintingSpare() {
    if (!this.paintingOpen) return 0;
    const state = ensurePainting(this.adventure, this.world.themeId);
    if (!state) return 0;
    const spare = convertSparePieces(state);
    if (!spare) return 0;
    resourcesFor(this.adventure).balance += spare * 2;
    this.adventure.revision++;
    this.callbacks.onSound('skill');
    this.publish(`${spare} 片多余的画片换成 ${spare * 2} 片彩笔碎片。`);
    return spare;
  }
  finishPainting(title) {
    const resources = resourcesFor(this.adventure);
    resources.balance += 6;
    resources.rerolls = Math.min(9, (resources.rerolls || 0) + 1);
    this.adventure.revision++;
    this.callbacks.onAlbum?.({ type: 'painting', themeId: this.world.themeId });
    this.callbacks.onSound('checkpoint');
    this.publish(`《${title}》补完啦！得到 6 片彩笔碎片和 1 张重抽券。`);
  }
  rerollPending(expectedId) {
    if (!this.isPaused || this.journey.pending?.id !== expectedId || !rerollReward(this.adventure, this.journey, this.survival)) return false;
    this.callbacks.onSound('skill'); this.publish(); return true;
  }
  roomSnapshot() {
    const world = this.world, state = this.roomState, room = currentRoom(world, state), player = this.players[0];
    const stall = stallAt(world, state, player), resources = resourcesFor(this.adventure);
    const caveMouth = caveMouthAt(room, player);
    const board = boardAt(world, player);
    const painting = this.paintingSnapshot();
    const traversal = room.traversal;
    const isClimbing = !!player.grip;
    const canDescend = !!climbEntryAt(traversal, player);
    const isDroppingFromGrip = !!player.launch?.isDrop;
    const cave = caveForPlayer(room, player);
    const traversalHint = cave ? (cave.id ? '跳过石台，走到神灯下，向上出洞' : '走到神灯下，向上出洞')
      : isClimbing ? player.grip.point.isLedge ? '再跳一次，或向下加跳松手' : '上下攀爬，向下加跳松手'
      : isDroppingFromGrip ? '朝岩壁移动，或向上抓住' : canDescend ? '向下抓住岩壁' : traversal?.name ? traversal.hint : '';
    return {
      roomId: room.id, depth: room.depth, kind: room.kind, name: cave?.name || traversal?.name || room.name || ROOM_KINDS[room.kind].name, isCleared: isRoomCleared(state), trait: room.trait || null,
      fieldHint:world.field ? fieldHint(world,state,player,this.elapsed) : null,
      courseHint: world.course?.hint || '',
      areaId: cave?.id, isOnLightBridge:player.ground?.skin === 'sunlight', isClimbing, canDescend, isDroppingFromGrip, traversalHint,
      ...(world.expedition && room.goals?.length ? { valleyHint:storyHint(room,state.story) } : world.valley ? { valleyHint:valleyHint(world,state,player) } : {}),
      ...(world.forest ? { forest: { ...state.forest, hint: forestHint(world, state.forest, player) } } : {}),
      ...roomProgress(world, state, this.difficulty.isExtraWave),
      layers: world.zones.map((zone, depth) => ({ kind: depth < state.path.length ? world.rooms[state.path[depth]].kind : depth === world.zones.length - 1 ? 'boss' : null, stars: state.stars[state.path[depth]] || 0 })),
      stars: starTotal(state), combo: state.combo, difficulty: this.adventure.difficulty,
      puzzle: room.puzzle ? { kind: room.puzzle.kind, ...PUZZLES[room.puzzle.kind] } : null,
      doors: world.doors.filter(item => item.roomId === room.id).map(item => ({ id: item.id })),
      prompt: stall ? (isStallSold(state, stall) ? '卖完了' : `买${SHOP_ITEMS[stall.id].name}`) : caveMouth ? caveMouth.label || (cave ? '出洞' : traversal?.cave?.name ? `进入${traversal.cave.name}` : '进洞') : board ? '看画板' : '',
      sets: setCounts(this.adventure), rerolls: resources.rerolls || 0, tierUp: resources.tierUp || 0,
      painting: painting ? { title: painting.title, placed: painting.placed, total: painting.total, carrying: painting.carrying, source: painting.source, isComplete: painting.isComplete } : null,
    };
  }
  recoverAt(point) {
    if (this.world.course && point?.paintedSafe) {
      const player = this.players[0];
      const safe = player.painted?.safe || this.world.start.painted;
      placePaintedPlayer(player, { ...safe, keepRetry: true }, player.safe);
      return false;
    }
    if (this.world.course && this.platforms[point?.platformId]?.painted) {
      const platform = this.platforms[point.platformId];
      placePaintedPlayer(this.players[0], platform.painted, platform);
      return false;
    }
    const platform = this.platforms[point.platformId];
    const isCargoReturned = !!this.world.field && recoverFieldCargo(this.world, this.roomState, platform, this.elapsed);
    rescue(this.players[0], platform, platform.x + point.offsetX, (platform.z || 0) + (point.offsetZ || 0));
    return isCargoReturned;
  }
  hurt(isFall = false, amount = 10, source) {
    const powers = upgradePower(this.adventure);
    const player = this.players[0];
    const beforeLife = this.survival.hp;
    if (isFall && this.difficulty.isFallFree) {
      // 轻松档掉坑不扣血，只送回刚才站稳的地方；这间房的“没掉坑”那颗星照样没有。
      const point=this.world.course ? { paintedSafe: true } : revivalPoint(player,this.platforms,true);
      const isCargoReturned = this.recoverAt(point);player.protection=1;
      recordHurt(this.roomState,true,false);this.callbacks.onSound('player-hurt');
      this.publish(isCargoReturned ? '甜品还在，带着它再上车吧！' : '掉下去了，回到刚才站的地方。');
      if (isCargoReturned) this.callbacks.onLifeChange?.(this.snapshot());
      return;
    }
    const isLanding = source === 'landing';
    const isFallDamage = isFall || isLanding;
    amount = isFall ? 25 : Math.max(1, Math.round(amount * this.difficulty.damage * (1 - 0.15 * setLevel(this.adventure, 'bubble'))));
    const shieldHits = this.world.course || isFallDamage ? null : consumeMagicShield(this.adventure, player, this.world.enemies, this.elapsed);
    for(const hit of shieldHits || [])this.recordHit(hit);
    const result = this.world.course ? takeDamage(this.survival, isFallDamage, amount, false) : shieldHits ? 'armor' : damageWithBuild(this.adventure, this.survival, powers, this.levelKey, player.safe?.zone ?? 0, isFallDamage, amount);
    if (!result) return;
    if (['hurt','death'].includes(result)) recordHurt(this.roomState, isFall, result === 'death');
    if(['shield','armor','courage'].includes(result))for(const hit of shieldCounter(this.adventure,player,this.world.enemies,this.elapsed))this.recordHit(hit);
    const lostHp = Math.max(0, beforeLife - this.survival.hp);
    this.damageNumbers.push({id:++this.damageSequence,x:player.x,y:player.y+2.5,z:player.z||0,at:this.elapsed,damage:lostHp,isPlayer:true,blocked:['armor','shield','courage'].includes(result)?amount:0});
    if (powers.cotton) player.knockVx *= 0.25;
    if (result === 'courage') player.protection = Math.max(player.protection, 4);
    if (result === 'hurt' && powers.breeze) {
      for (const enemy of this.world.enemies) if (!enemy.isDefeated && !enemy.isDormant && Math.hypot(enemy.x-player.x, enemy.y-player.y) < 4) {
        enemy.x = Math.max(enemy.minX, Math.min(enemy.maxX, enemy.x + Math.sign(enemy.x-player.x)*2)); enemy.boundUntil = this.elapsed+0.8;
      }
    }
    if (result === 'armor' || result === 'courage') { this.talentEffect = { x:player.x, y:player.y+1, at:this.elapsed, isShield:true }; this.publish(result === 'armor' ? '小本领挡住了伤害！' : '小小勇气保护你！'); }
    if (result === 'shield') { this.talentEffect = { x:this.players[0].x, y:this.players[0].y + 1, at:this.elapsed, isShield:true }; this.publish('彩虹护盾挡住啦！'); }
    if (result === 'hurt') {
      const message = isLanding ? `高处落地，扣了 ${lostHp} 点血。` : `血量 ${this.survival.hp}/${this.survival.maxHp}，小心前方！`;
      this.publish(isLanding && !lostHp ? '落地受伤，补给帮你回了血。' : message);
    }
    if (result === 'death') {
      this.revival = this.world.course ? courseContinuePoint(this.world, this.checkpointId) : revivalPoint(player, this.platforms, isFall);
      this.pause(true);
      this.publish(this.survival.lives ? (this.world.course ? `扣掉一条命，还剩 ${this.survival.lives} 条。从小红旗继续。` : `扣掉一条命，还剩 ${this.survival.lives} 条。`) : '生命用完了，这次冒险结束。');
    }
    if(isFall && result !== 'death'){this.recoverAt(this.world.course ? { paintedSafe: true } : revivalPoint(player,this.platforms,true));player.protection=1;}
    this.callbacks.onSound(result==='death'?'life-lost':['shield','armor','courage'].includes(result)?'block':'player-hurt');
    this.callbacks.onLifeChange?.(this.snapshot());
  }
  revive() {
    if (!reviveSurvival(this.survival)) return false;
    const isCargoReturned = this.recoverAt(this.revival || revivalPoint(this.players[0], this.platforms, true));
    if (this.world.course) {
      const boss = this.world.enemies.find(enemy => enemy.isBoss && !enemy.isDefeated);
      if (boss) {
        Object.assign(boss, { isDormant: true, isWarning: false, attackStage: 'rest', attackTime: 0, progress:0 });
        this.world.course.gust = 0;
        this.waves = [];
        this.enemyShots = [];
      }
      this.snapCamera();
    }
    this.revival = undefined; this.players[0].protection=3;
    if(this.adventure.revivalWaves){this.adventure.revivalWaves--;this.enemyShots=this.enemyShots.filter(shot=>shot.bossId||Math.hypot(shot.x-this.players[0].x,shot.y-this.players[0].y)>18);this.skillEffects.burst(this.players[0].x,this.players[0].y+1,this.elapsed,true);}
    this.clearInput(); this.publish(isCargoReturned ? '甜品还在，带着它再上车吧！' : (this.world.course ? '回到小红旗，继续加油！' : '就在这里接着走，继续加油！'));
    // 帮一把：同一间房倒下两次，起来时送一层护盾。
    if (!this.world.course && this.roomState.downs >= 2 && getPlaySettings().isHelpOn) { (this.adventure.magic ||= newMagic()).shield = 1; this.publish('送你一层护盾，再试一次！'); }
    this.callbacks.onLifeChange?.(this.snapshot()); return true;
  }
  tick() {
    if (this.isPaused) return;
    if (this.survival.phase !== 'alive') return;
    if (this.world.course) {
      this.adventure.rainbowRemaining = Math.max(0, (this.adventure.rainbowRemaining || 0) - STEP);
    } else if (this.updateLifeLoot()) return;
    this.survival.shieldRemaining = Math.max(0, this.survival.shieldRemaining - STEP);
    moveCampaignPlatforms(this.world.lifts, this.elapsed);
    stepMechanisms(this.world, this.players[0], this.elapsed, STEP, this.isReducedMotion);
    if (this.world.field) syncField(this.world,this.roomState,this.elapsed);
    if (this.world.expedition) syncStory(this.world,this.roomState,this.elapsed,this.players[0]);
    const nearby = item => this.players.some(p => Math.abs(item.x-p.x)<45 && Math.abs(item.y-p.y)<24);
    const activeRoom = currentRoom(this.world, this.roomState);
    const isInCave = !!this.players[0].safe?.isCave;
    const caveId = this.players[0].safe?.caveId;
    const platforms = this.platforms.filter(p => !!p.isCave === isInCave && p.caveId === caveId && nearby(p)), enemies = this.world.enemies.filter(nearby);
    const wasFlying = !!this.adventure.effects?.hotAirBalloon;
    if (!this.world.course) { tickResources(this.adventure, STEP); tickEffects(this.adventure, STEP); }
    if (wasFlying && !this.adventure.effects.hotAirBalloon) {
      this.players[0].vy = 0;
      this.publish('热气球时间到，往平台上落吧！');
    }
    if (!this.world.course && useRecovery(this.adventure, this.survival, upgradePower(this.adventure))) this.publish('回血 +10！');
    if (this.world.course) syncPaintedCourse(this.world, this.players[0]);
    // 同屏主动出手的怪最多 3 只。
    const attackBounds = this.attackBounds();
    const practiceEnd = activeRoom.traversal?.practiceUntilX;
    const attackRight = this.players[0].x < practiceEnd ? Math.min(practiceEnd, attackBounds.right) : attackBounds.right;
    stepAdventureEnemies(enemies, this.players, STEP, this.elapsed, this.enemyShots, {
      bounds: { left: attackBounds.left, right: attackRight }, maxAttackers: 3,
      allEnemies: this.world.enemies, lure: this.lure, attackGate: this.attackGate, warningBonus: this.world.warningBonus,
    });
    const previousBoss=currentBoss(this.world),previousStage=previousBoss?.attackStage;
    stepBosses(this.world,this.players[0],STEP,this.elapsed,this.enemyShots,this.adventure,this.survival.lives);
    const nextBoss = currentBoss(this.world);
    if (nextBoss?.arenaKind==='castle' && nextBoss.bellTime===nextBoss.elapsed) this.callbacks.onSound('tower-chime');
    if (nextBoss?.arenaKind && nextBoss.attackStage==='weak' && previousStage!=='weak') this.callbacks.onSound('flower');
    if (nextBoss?.attackStage === 'warning' && previousStage !== 'warning') this.callbacks.onSound('boss-warning');
    // 即使从高路跳过小红旗，首领战也能从场外再试。
    // 原画在 stepBosses 前已按第 9 幅唤醒首领，previousBoss 已有值；旗号不同或首次激活时补记，相同则不存盘。
    if (this.world.course && nextBoss) {
      const flagId = this.world.bossArenas[nextBoss.arenaId].checkpointId;
      if (!previousBoss || this.checkpointId !== flagId) {
        if (this.checkpointId !== flagId) this.checkpointId = flagId;
        this.callbacks.onCheckpoint?.(this.snapshot());
      }
    }
    const spawned = [];
    const icicles = this.waves.length ? icicleTargets(this.world, this.roomState.roomId, this.elapsed) : [];
    const courseShotBounds = this.world.course ? {
      left: this.players[0].x - 52, right: this.players[0].x + 52,
      bottom: this.players[0].y - 32, top: this.players[0].y + 32,
    } : attackBounds;
    for (const wave of this.waves) {
      if (wave.isCourseShot) {
        const body = this.players[0];
        const aimX = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
        const aimY = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
        let ax = aimX || this.gamepadDirection || 0;
        let ay = aimY || (this.world.course ? this.gamepadVertical || 0 : 0);
        const aim = Math.hypot(ax, ay) || 1;
        wave.aimX = ax / aim;
        wave.aimY = ay / aim;
        wave.throwX = body.x;
        wave.throwY = body.y;
      }
      if (wave.isCourseShot && wave.kind === 'boomerang' && !wave.isReturning) {
        wave.throwBounds = courseShotBounds;
      }
      if (wave.isCourseShot && wave.flightBounds) wave.flightBounds = courseShotBounds;
      const isPreparingThrow = wave.isWindingUp && !wave.slope;
      // 宽屏光刃可能越过玩家周围的物理更新范围，命中不能只检查 nearby。
      const result = stepAdventureWave(wave, this.world.enemies, platforms, STEP, this.elapsed, this.players[wave.ownerIndex ?? 0], this.enemyShots, icicles);
      if (isPreparingThrow && !wave.isWindingUp) this.callbacks.onSound(wave.kind + ':fire');
      if (wave.clash) {
        this.skillEffects.burst(wave.clash.x,wave.clash.y,this.elapsed,false,true);
        this.callbacks.onSound(wave.clash.isIcicle ? `${attackSource(wave)}:hit` : 'lightblade:clash');
      }
      const hits = result.hits;
      if (wave.bonusEffect && hits.some(hit => hit.damage)) {
        const target = hits.find(hit => hit.damage).enemy;
        this.skillEffects.burst(target.x, target.y + target.height / 2, this.elapsed, false, true, wave.bonusEffect);
        delete wave.bonusEffect;
      }
      const bloom = bloomAtHit(wave, hits, this.world.enemies, this.elapsed); if (bloom) this.talentEffect = bloom;
      spawned.push(...result.spawned);
      for (const hit of hits) this.recordHit({...hit,source:attackSource(wave)});
      if (wave.burst) this.skillEffects.burst(wave.burst.x, wave.burst.y, this.elapsed, false, !!currentBoss(this.world));
    }
    this.waves = [...this.waves.filter(w => w.isActive), ...spawned];
    this.players.forEach((player, index) => {
      const isSingle = this.players.length === 1;
      const left = index === 0 ? this.keys.has('KeyA') || this.hasControl('left') || isSingle && this.keys.has('ArrowLeft') : this.keys.has('ArrowLeft');
      const right = index === 0 ? this.keys.has('KeyD') || this.hasControl('right') || isSingle && this.keys.has('ArrowRight') : this.keys.has('ArrowRight');
      const manualDown = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.has('drop');
      const manualUp = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.has('up');
      const down = manualDown || this.hasControl('drop');
      const up = manualUp || this.hasControl('up');
      const isCourse = !!this.world.course;
      const previousY = player.y, wasGrounded = player.isGrounded;
      const wasClimbing = !!player.grip;
      const powers = upgradePower(this.adventure, index);
      const speedMultiplier = (player.inkUntil > this.elapsed ? 0.65 : 1) * (1 + (!player.isGrounded ? (powers.air || 0) * 0.05 : 0) + (player.hasteUntil > this.elapsed ? 0.12 : 0));
      const jumpHeld = isCourse ? (this.keys.has('Space') || this.hasControl('jump')) : (this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.hasControl('jump'));
      const isBraking = powers.feather && !wasGrounded && !down && player.vy < -3 && jumpHeld;
      if (isBraking) player.vy = -3;
      player.fallPeak = wasGrounded || wasClimbing || isBraking || player.vy > 0 ? player.y : Math.max(player.fallPeak ?? player.y, player.y);
      const isManualHorizontal = ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].some(key => this.keys.has(key)) || this.touch.has('left') || this.touch.has('right');
      const isFlying = !!powers.balloonFlight;
      let result;
      if (isCourse) {
        const ax = isManualHorizontal ? Number(right) - Number(left) : (this.gamepadDirection || 0);
        let ay = Number(manualUp) - Number(manualDown);
        if (!manualUp && !manualDown) ay = this.gamepadVertical || Number(this.gamepad?.has('up')) - Number(this.gamepad?.has('drop'));
        const useHeld = this.keys.has('KeyL') || this.hasControl('use');
        const use = useHeld && !this.courseUseHeld;
        this.courseUseHeld = useHeld;
        const sceneBefore = player.painted?.scene;
        result = stepPaintedCourse(this.world, player, { x: ax, y: ay, jump: this.jumps[index], held: jumpHeld, speed: speedMultiplier, use }, STEP);
        // 本帧从其他幅走进第 9 幅时记下战前旗，跳过第 8 段红旗也能从这里重试。
        const bossArena = this.world.bossArenas?.[0];
        const bossHere = bossArena && this.world.enemies[bossArena.bossId - 1];
        if (sceneBefore !== 9 && player.painted?.scene === 9 && bossArena && !bossHere?.isDefeated && this.checkpointId !== bossArena.checkpointId) {
          this.checkpointId = bossArena.checkpointId;
          this.callbacks.onCheckpoint?.(this.snapshot());
        }
      } else {
        let vertical = Number(up) - Number(down);
        if (isFlying) vertical = manualUp || manualDown ? Number(manualUp) - Number(manualDown) : this.gamepadVertical || 0;
        if (activeRoom.wind) pushInWind(activeRoom, this.roomState.field, player, STEP);
        const bounds = this.roomBounds();
        if (isFlying) bounds.maxY = nextBoss ? this.world.bossArenas[nextBoss.arenaId].y + 7 : balloonCeiling(activeRoom, player);
        result = stepTraversal(player, { course: this.world.course, elapsed: this.elapsed, held: !down && jumpHeld, direction: isManualHorizontal ? Number(right) - Number(left) : (this.gamepadDirection || 0), vertical, depth: 0, speedMultiplier, isFlying, jump: this.jumps[index] && !down, drop: this.jumps[index] && down }, platforms, this.platforms, STEP, { isFiniteLife: true, ...bounds }, activeRoom.traversal);
      }
      this.jumps[index] = false;
      if (isFlying || result.isJumped || result.isDropped || player.grip) player.fallPeak = player.y;
      if (result.isTraversed) {
        player.fallPeak = player.y;
        this.snapCamera();
        this.waves = [];
        this.enemyShots = [];
        this.callbacks.onSound('checkpoint');
        const cave = caveForPlayer(activeRoom, player);
        this.publish(this.world.forest ? forestHint(this.world, this.roomState.forest, player) : cave?.name ? `进入${cave.name}` : cave ? '进洞啦，往里找宝物。' : '出来啦，继续往前走。');
        this.callbacks.onLifeChange?.(this.snapshot());
      }
      constrainBossArena(this.world,player);
      if (result.isRescued) { this.hurt(true); return; }
      if (player.isGrounded) {
        const dropHeight = player.fallPeak - player.y;
        player.fallPeak = player.y;
        if (!wasGrounded && !wasClimbing && !result.isTraversed) {
          if (powers.safeLanding && dropHeight > 4.2) player.protection = Math.max(player.protection, 1.2);
          const damage = this.world.course || player.ground?.skin === 'safety-net' ? 0 : landingDamage(dropHeight);
          if (damage) {
            player.protection = Math.max(player.protection, 1);
            this.hurt(false, powers.safeLanding ? damage / 2 : damage, 'landing');
            if (this.survival.phase !== 'alive') return;
          }
        }
      }
      if (player.isGrounded && player.ground?.isCheckpoint && !player.ground.isMoving && !player.ground.isFinish && this.checkpointId !== player.ground.id) {
        this.checkpointId = player.ground.id;
        if (this.world.course) {
          this.callbacks.onSound('checkpoint');
          this.publish('小红旗记住这里啦！');
          this.callbacks.onCheckpoint?.(this.snapshot());
        }
      }
      if (result.note) this.callbacks.onSound('tower-chime');
      else if (result.isJumped) this.callbacks.onSound(player.flight ? 'flower' : 'jump');
      if (player.safe.isCheckpoint && player.safe.progress > this.checkpoint) {
        this.checkpoint = player.safe.progress; this.callbacks.onSound('checkpoint');
      }
      if (player.ground) {
        const completed = player.ground.milestone || player.ground.zone;
        for (let n = 1; n <= completed; n++) this.visited.add(n);
      }
      if (!wasGrounded && player.isGrounded && powers.landing && this.elapsed > (player.nextLanding || 0)) {
        player.nextLanding = this.elapsed + 1.6;
        for (const hit of areaAttack(player.x, player.y + 0.8, 2.5 + powers.landing, enemies, this.elapsed, powers)) this.recordHit(hit);
        this.skillEffects.burst(player.x, player.y + 0.5, this.elapsed);
      }
      while (this.visited.has(this.furthestPlatform+1)) this.furthestPlatform++;
      // 斜俯视镜头很近，追踪武器按整张画打，不能只打镜头里那一小块。
      const shotBounds = this.world.course
        ? { left: player.x - 52, right: player.x + 52, bottom: player.y - 32, top: player.y + 32 }
        : attackBounds;
      this.stepPlayerAttack(player, index, powers, shotBounds);
      for (const hazard of this.world.hazards) if (!this.world.course && touchingHazard(player,hazard,this.elapsed)) { player.protection=1; this.hurt(false,15); if(this.survival.phase!=='alive')return; }
      const hpBeforeSupply = this.survival.hp;
      const supply = takeRoomSupply(this.world,this.claimedSupplies,player,this.survival,this.adventure,powers);
      if (supply) {
        this.supplyViews.get(supply.id).visible = false;
        this.skillEffects.burst(supply.x,supply.y,this.elapsed,true);
        this.adventure.revision++;
        if (supply.kind === 'piece') this.callbacks.onAlbum?.({ type: 'piece', id: supply.id });
        this.callbacks.onSound(supply.kind === 'hotAirBalloon' ? 'skill' : 'flower');
        const medkit = this.world.course && hpBeforeSupply === this.survival.maxHp ? '捡到爱心啦，血量已满！' : '补好血啦！';
        this.publish({ hotAirBalloon: '坐上热气球啦！上下左右飞，松开就停。', piece: '找到一块画片！', medkit, life: '血瓶 +1 条命！' }[supply.kind]);
        this.callbacks.onLifeChange?.(this.snapshot());
      }
      for (const sw of this.world.switches) if (!this.world.course && !sw.isOpen && player.ground?.id === sw.platformId && Math.abs(player.x-sw.x)<1) {
        sw.isOpen=true; this.platforms[sw.bridgeId].isEnabled=true; this.publish('星星亮了，小桥打开啦！');
      }
      for (const spring of this.world.springs) if (!this.world.course && !isFlying && touchSpring(player, spring)) {
        this.springViews.get(spring).userData.pressedAt=this.elapsed;
        this.callbacks.onSound('jump'); this.publish('弹簧花送你跳高高！');
      }
      const isRiding = isCourse && !!(player.vine || player.rope || player.flight);
      for (const enemy of enemies.filter(e => !e.isDormant)) {
        if (isRiding && !enemy.isBoss) continue;
        const contact = touchEnemy(player, enemy, previousY, this.elapsed);
        if (contact === 'stomp' || contact === 'hit') { this.recordHit({enemy,isDefeated:contact==='stomp',damage:enemy.lastDamage,blocked:enemy.lastBlocked});this.callbacks.onSound('hit'); }
        if (contact === 'bump') { player.protection += (powers.shield || 0); this.hurt(false, (enemy.isBoss?20:enemy.touchDamage || (enemy.behavior==='charge'?15:10)) * cycleModifiers(this.adventure.cycle).damage); if (this.survival.phase !== 'alive') return; }
      }
      if (nextBoss?.hazardHit && !nextBoss.isDefeated && player.protection<=0) {
        player.protection = 1.5;
        this.hurt(false, 15);
        if (this.survival.phase !== 'alive') return;
      }
      if (powers.cleanse && !resourcesFor(this.adventure).cleanseCooldown) {
        const nearbyShots = this.enemyShots.filter(shot => shot.isActive && Math.hypot(shot.x-player.x, shot.y-player.y-0.8) < 4).slice(0,3);
        if (nearbyShots.length) { nearbyShots.forEach(shot => { shot.isActive = false; }); this.adventure.resources.cleanseCooldown = 8; this.talentEffect = { x:player.x, y:player.y+1, at:this.elapsed, isShield:true }; }
      }
      for (const shot of this.enemyShots) if (shot.isActive && overlapsDepth(player, shot) && Math.abs(shot.x-player.x) < 0.9 && (['ink','vine','shock'].includes(shot.kind) ? player.y <= shot.y+0.45 && player.y+1.65 >= shot.y : Math.abs(shot.y-player.y-0.8) < 1)) {
        if (isRiding && !shot.bossId) continue;
        if (shot.kind === 'ink') { player.inkUntil = this.elapsed+0.6; continue; }
        if (player.protection > 0) continue;
        shot.isActive = false; player.protection = 1 + (powers.shield || 0); player.knockTime = 0.2; player.knockVx = Math.sign(shot.vx) * 3;
        this.hurt(false, (shot.damage || 10) * cycleModifiers(this.adventure.cycle).damage); if (this.survival.phase !== 'alive') return;
      }
      for (const treasure of this.world.treasures.filter(nearby)) {
        const view = this.treasureViews.get(treasure.id);
        if (!view.isCollected && view.growingPlatform?.isEnabled !== false && overlapsDepth(player, treasure) && Math.abs(player.x - treasure.x) < 0.9 + (powers.magnet || 0) * 1.4 && Math.abs(player.y + 0.9 - treasure.y) < 1.25 + (powers.magnet || 0) * 0.9) {
          view.isCollected = true; view.mesh.visible = false; this.collected++;
          this.collectedIds.push(treasure.id);
          if (this.world.course && view.kind === 'rainbow') this.adventure.rainbowRemaining = 15;
          const isGrown = !this.world.course && collectGrowth(this.adventure,this.survival);
          const item = COLLECTIBLES[view.kind];
          this.pickups.push({ id: treasure.id, kind: view.kind, points: item.points, x: treasure.x, y: treasure.y + (this.world.course ? 2.4 : 1), z: treasure.z || 0, at: this.elapsed });
          this.callbacks.onSound('flower');
          // 拾取点已经显示分值，顶部留给下一跳的提示。
          if (this.world.course) this.publish();
          else this.publish(isGrown ? `成长啦！血量上限 +20，攻击 +10%！` : `找到${item.phrase}，+${item.points} 分！`);
        }
      }
      if (!this.world.course) this.stepRooms(player, powers);
    });
    this.enemyShots = this.enemyShots.filter(s => s.isActive).slice(-40);
    if (this.survival.phase !== 'alive') return;
    this.distance = Math.max(this.distance, ...this.players.map(player => Math.floor(player.x)));
    const isAtFinish = this.players.some(player => player.isGrounded && player.ground?.isFinish
      && (!this.world.course || player.x >= player.ground.x - .65));
    if (isAtFinish && !this.isCompleted && areBossesDefeated(this.world)) {
      this.visited = new Set(this.world.zones.map(z => z.id + 1)); this.furthestPlatform = this.world.zones.length;
      this.isCompleted = true; this.pause(true); this.callbacks.onSound('checkpoint');
      if (this.world.course) {
        this.publish('到终点啦！');
      } else {
        // 首领保底一张传奇。过完一章血量上限和攻击各长一点，再给 12 片碎片。
        grow(this.adventure,this.survival,'heart');grow(this.adventure,this.survival,'power');
        openRoomReward(this.adventure,this.journey,this.survival,`finish:${this.levelKey}`,'boss','power',this.difficulty.rarityBonus);
        resourcesFor(this.adventure).balance += 12 + (upgradePower(this.adventure).pocket ? 4 : 0);
        this.publish('关卡完成啦！宝物和勇气，都是你的收获。');
      }
      this.callbacks.onComplete?.(this.snapshot());
    }
  }
  attackBounds() {
    const halfHeight = this.camera.top || 18;
    const halfWidth = this.camera.right * (this.frameView?.side ?? 1);
    return { left: this.cameraX - halfWidth, right: this.cameraX + halfWidth,
      bottom: this.cameraY - halfHeight * (this.frameView?.bottom ?? 1), top: this.cameraY + halfHeight };
  }
  stepPlayerAttack(player, index, powers, bounds) {
    const adventure = this.adventure;
    let castId = null;
    // J 打当前手上那把武器（按住连发），K 放「当前选中的技能」。
    const attackPressed = this.attackPresses.has('KeyJ') || this.attackPresses.has('attack');
    const attackHeld = this.keys.has('KeyJ') || this.hasControl('attack');
    if (this.world.course) {
      this.attackPresses.clear();
      if (!attackPressed && !attackHeld) return;
      const shots = fireCourseAttack(player, this.elapsed, bounds, this.survival.character, adventure.rainbowRemaining > 0);
      if (shots.length) {
        this.waves.push(...shots);
        if (!shots[0].isWindingUp) this.callbacks.onSound(shots[0].kind + ':fire');
      }
      return;
    }
    const magic = adventure.magic, weapon = currentWeapon(adventure);
    if (!player.grip && !player.crawl && !magic.active.length && WEAPONS[weapon] && (attackPressed || attackHeld)) this.firePlayerWeapon(player, index, powers, bounds, weapon);
    const spellPressed = this.attackPresses.has('KeyK') || this.attackPresses.has('spell');
    if (spellPressed) {
      const selected = selectedSkillId(adventure);
      const inFlight = Object.values(player.weaponShots || {}).some(time => time > this.elapsed);
      const isBusy = this.waves.length > 0 || inFlight;
      const isCasting = magic.active.length > 0;
      if (selected && isBurstSkill(selected) && !player.grip && !player.crawl && !isCasting && magic.gap <= STEP) {
        const bursts = fireBurstSkill(player, this.elapsed, bounds, adventure, selected, index);
        if (bursts.length) {
          this.waves.push(...bursts);
          applyWeaponTalent(this.survival, bursts);
          for (const kind of new Set(bursts.map(attackSource))) this.callbacks.onSound(`${kind}:fire`);
        } else this.publish(skillUnavailableMessage(adventure, { isBusy, isCasting }));
      } else if (selected && isChargeSpell(selected) && magic.ready.includes(selected) && magic.gap <= STEP && !isBusy
        && !player.grip && !player.crawl && !isCasting) {
        castId = selected;
      } else {
        this.publish(skillUnavailableMessage(adventure, { isBusy, isCasting }));
      }
    }
    this.attackPresses.clear();
    const result = stepMagic(adventure, this.survival, player, this.world.enemies, this.enemyShots, STEP, this.elapsed,
      bounds, { hits: this.spellHits, castId });
    this.spellHits = 0;
    for (const hit of result.hits) this.recordHit(hit);
    for (const effect of magic.active) this.callbacks.onSound(`${effect.id}:loop`);
    for (const event of result.events) this.callbacks.onSound(`${event.id}:${event.type}`);
    this.callbacks.onSound(this.waves.some(wave => wave.firingWeapon === 'flame' || wave.kind === 'flame') ? 'flame:loop' : 'flame:stop');
  }
  firePlayerWeapon(player, index, powers, bounds, id) {
    const adventure = this.adventure;
    const shots = fireLoadout(player, this.elapsed, bounds, adventure, index, this.waves, id);
    if (!shots.length) return;
    const resources = resourcesFor(adventure);
    if (powers.bind && !resources.bindCooldown) {
      resources.bindCooldown = 5;
      const charge = { isUsed: false };
      for (const shot of shots) shot.bindingCharge = charge;
    }
    if (powers.lure && !resources.lureCooldown) {
      resources.lureCooldown = 8;
      this.lure = { x: player.x - player.facing * 2, y: player.y, until: this.elapsed + 3 };
      this.talentEffect = { ...this.lure, at: this.elapsed };
    }
    applyWeaponTalent(this.survival, shots);
    if (powers.companion && this.elapsed >= (player.nextCompanion || 0)) {
      player.nextCompanion = this.elapsed + 3 / powers.companion;
      shots[0].damage += 10 + 4 * powers.companion;
      shots[0].bonusEffect = 'firefly';
    }
    this.waves.push(...shots);
    this.callbacks.onSound(`${id}:fire`);
  }
  recordHit(hit) {
    if (!this.world.course && hit.damage) {
      // 武器或冷却主动技打中才给充能大招攒能量；大招自己和护盾反击不算。
      if (WEAPONS[hit.source] || isBurstSkill(hit.source)) this.spellHits++;
      const frost = setLevel(this.adventure, 'frost');
      if (frost && !hit.enemy.isBoss) hit.enemy.slowUntil = Math.max(hit.enemy.slowUntil || 0, this.elapsed + frost);
    }
    if(hit.damage || WEAPONS[hit.source] || isBurstSkill(hit.source))this.callbacks.onSound(`${hit.source || 'blade'}:${hit.isDefeated?'defeat':'hit'}`);
    if(hit.blocked)this.callbacks.onSound('block');
    if(hit.damage || hit.blocked) {
      const recent=this.damageNumbers.find(item=>item.enemyId===hit.enemy.id&&item.damage===hit.damage&&item.blocked===hit.blocked&&this.elapsed-item.at<.2);
      if(recent)recent.count++;
      else {
        const sequence=++this.damageSequence,lane=sequence%3;
        this.damageNumbers=this.damageNumbers.filter(item=>item.enemyId!==hit.enemy.id||item.lane!==lane);
        this.damageNumbers.push({id:sequence,enemyId:hit.enemy.id,lane,count:1,x:hit.enemy.x+(lane-1)*1.8,y:hit.enemy.y+hit.enemy.height+.25+(lane%2)*.7,z:hit.enemy.z||0,at:this.elapsed,damage:hit.damage || 0,blocked:hit.blocked || 0,isBoss:!!hit.enemy.isBoss});
      }
    }
    if(hit.isDefeated)this.rewardEnemy(hit.enemy);
  }
  rewardEnemy(enemy) {
    if (this.defeatedIds.includes(enemy.id)) return;
    this.defeatedIds.push(enemy.id); enemy.defeatedAt=this.elapsed;
    const points = enemy.points + (enemy.drop ? COLLECTIBLES[enemy.drop].points : 0);
    this.pickups.push({ id: 'enemy-' + enemy.id, kind: enemy.drop, points, x: enemy.x, y: enemy.y + 2, z: enemy.z || 0, at: this.elapsed });
    if (enemy.isBoss) for (const shot of this.enemyShots) if (shot.bossId === enemy.id) shot.isActive = false;
    if (this.world.course) {
      if (enemy.isBoss) this.callbacks.onSound('boss-defeat');
      this.publish(enemy.isBoss ? `打赢了${enemy.name}！往右走到终点旗。` : `打败${enemy.isElite ? '精英怪' : '小怪'}，+${points} 分！`);
      return;
    }
    // 普通小怪低频掉一份补给，靠近后才弹出选择；首领、分裂出来的和召唤出来的不掉。
    rollCombatLoot(this.combatLoot ||= newCombatLoot(), this.world, enemy, this.players[0], this.adventure);
    if (enemy.kind === 'candy' || enemy.trait === 'split') releaseCandyChildren(enemy, this.world.enemies);
    // 打倒小怪留下一片画片，就是它自己的样子。
    const piece = this.givePaintingPiece(enemy);
    if (recordCombo(this.roomState)) { resourcesFor(this.adventure).balance += 2; this.comboNotice = `连击 ${this.roomState.combo}，得到 2 片碎片！`; }
    if (enemy.isBoss) this.callbacks.onAlbum?.({ type: 'boss', themeId: this.world.themeId });
    else if (!enemy.parentId) this.callbacks.onAlbum?.({ type: 'kill', kind: enemy.kind });
    const powers = upgradePower(this.adventure);
    const reward = recordDefeat(this.adventure, this.survival, powers, enemy, this.levelKey);
    if (reward?.message) this.recoveryNotice = reward.message;
    completeEncounter(this.adventure, powers, this.world, enemy.zone, this.levelKey);
    this.players.forEach((p, index) => { if (upgradePower(this.adventure, index).haste) p.hasteUntil = this.elapsed + 2 + upgradePower(this.adventure,index).haste; });
    if(enemy.isBoss)this.callbacks.onSound('boss-defeat');
    this.publish(enemy.isBoss ? `${enemy.name}挑战成功！去出口领奖励。` : `打败小怪，+${points} 分！${[this.comboNotice, this.recoveryNotice, piece ? `得到一片${piece.name}画片！` : ''].filter(Boolean).join('')}`); this.recoveryNotice = ''; this.comboNotice = '';
  }
  givePaintingPiece(enemy) {
    if (enemy.isBoss || enemy.parentId || enemy.isSummoned) return null;
    const state = ensurePainting(this.adventure, this.world.themeId);
    if (!state || !collectPiece(state, enemy.kind)) return null;
    this.adventure.revision++;
    return MONSTERS[enemy.kind];
  }
  selectReward(index, expectedId, expectedPlayer) {
    if (this.survival?.phase && this.survival.phase !== 'alive' || !this.isPaused || this.journey.pending?.id !== expectedId || this.journey.pending?.player !== expectedPlayer) return false;
    if (!chooseReward(this.adventure, this.journey, index, this.survival)) return false;
    this.players.forEach(p => this.skillEffects.burst(p.x, p.y + 1, this.elapsed, true));
    this.callbacks.onSound('skill'); this.publish(); return true;
  }
  recyclePending(expectedId, expectedPlayer) {
    if (!this.isPaused || this.survival.phase !== 'alive' || this.journey.pending?.id !== expectedId || this.journey.pending?.player !== expectedPlayer) return false;
    if (!recycleReward(this.adventure, this.journey)) return false;
    this.publish('奖励换成彩笔碎片了！'); return true;
  }
  exportAdventure() { return structuredClone(this.adventure); }
  exportState() {
    return {arenaRevision:this.world.course?.arenaRevision,courseRevision: this.world.course?.revision, projectiles:saveProjectiles(this.waves,this.enemyShots),combatLoot:structuredClone(this.combatLoot || newCombatLoot()),supplies:[...(this.claimedSupplies || [])],mechanisms:mechanismSave(this.world),survival:structuredClone(this.survival),checkpointId:this.checkpointId,revival:this.revival ? {...this.revival} : undefined,isCompleted:this.isCompleted,version:this.world.version,lure:this.lure,seed:this.seed,levelId:(this.stage || this.level).id,elapsed:this.elapsed,collectedIds:this.collectedIds,defeatedIds:this.defeatedIds,
      adventure: structuredClone(this.adventure), journey: structuredClone(this.journey), rooms: structuredClone(this.roomState),
      visited:[...this.visited],switches:this.world.switches.filter(s=>s.isOpen).map(s=>s.id),
      rungBells: this.world.course?.bells?.map(b => b.openedAt),
      brokenIcicles: this.world.hazards.filter(hazard => hazard.isBroken).map(hazard => hazard.id),
      enemies:this.world.enemies.map(saveEnemy),
      players:this.players.map(p=>({safeId:p.safe.id,safeX:p.safeX,safeZ:p.safeZ,recoveries:p.recoveries,facing:p.facing,protection:p.protection,shotRemaining:Math.max(0,(p.nextShot || 0)-this.elapsed),inkRemaining:Math.max(0,(p.inkUntil || 0)-this.elapsed),
        ...(this.adventure.effects?.hotAirBalloon && !p.isGrounded && !p.crawl && this.survival.phase === 'alive' ? { balloonPosition: { x: p.x, y: p.y } } : {}),
        ...(this.world.field && p.isGrounded && p.ground?.isMoving ? {ride:{id:p.ground.id,offset:p.x-p.ground.x}} : {}),
        companionRemaining: Math.max(0, (p.nextCompanion || 0) - this.elapsed),
        ...(p.painted ? { painted: (() => {
          const airborne = !p.painted.grounded || p.painted.flight || p.painted.vine || p.painted.rope;
          const spot = airborne ? (p.painted.safe || p.painted) : p.painted;
          const bells = p.painted.bells;
          const rung = bells instanceof Set || Array.isArray(bells) ? [...bells].filter(n => Number.isInteger(n)) : [];
          const pathTo = Number.isInteger(spot.pathTo) && spot.pathTo > 0 ? spot.pathTo : 0;
          return { scene: spot.scene, u: spot.u, v: spot.v, bells: rung, ...(pathTo ? { pathTo } : {}) };
        })() } : {}),
        weaponCycles:{...p.weaponCycles},weaponShots:Object.fromEntries(Object.entries(p.weaponShots || {}).map(([id,value])=>[id,Math.max(0,value-this.elapsed)]))}))};
  }
  restoreState(state) {
    if (state.version!==this.world.version || state.seed!==this.seed || state.levelId!==(this.stage || this.level).id) throw new Error('存档地图不一致');
    this.adventure = this.world.course ? courseAdventure(this.seed, state.adventure) : migrateAdventure(structuredClone(state.adventure));
    this.journey = this.world.course ? newJourney() : structuredClone(state.journey);
    resourcesFor(this.adventure);
    this.lure = this.world.course ? undefined : state.lure;
    this.roomState = structuredClone(state.rooms);
    if (this.world.field) syncField(this.world,this.roomState,state.elapsed);
    if (this.world.valley) syncWaterRoutes(this.world, this.roomState.water, state.elapsed);
    if (this.world.expedition) syncStory(this.world,this.roomState,state.elapsed);
    if (this.world.forest) syncForestRoutes(this.world, this.roomState.forest);
    this.applyRoomRules();
    this.survival = this.world.course ? courseSurvival(state.survival) : migrateSurvival(state.survival || newSurvival()); this.checkpointId = state.checkpointId ?? state.players[0].safeId;
    this.revival = state.revival ? {...state.revival} : undefined;
    this.isCompleted=!!state.isCompleted;
    this.combatLoot = this.world.course ? newCombatLoot() : structuredClone(state.combatLoot || newCombatLoot());
    this.claimedSupplies=[...(state.supplies || [])];restoreMechanisms(this.world,state.mechanisms,state.elapsed);
    const brokenIcicles = new Set(state.brokenIcicles);
    for (const hazard of this.world.hazards) {
      if (hazard.kind === 'icicle') hazard.isBroken = brokenIcicles.has(hazard.id);
    }
    for(const id of this.claimedSupplies)if(this.supplyViews?.has(id))this.supplyViews.get(id).visible=false;
    Object.assign(this,restoreProjectiles(state.projectiles));
    if (this.world.course) {
      if (this.world.course.bells) {
        const bells = this.world.course.bells;
        bells.forEach((b, i) => { b.openedAt = state.rungBells?.[i] ?? null; });
        tickBells(bells, state.elapsed);
      }
      this.players[0].character = this.survival.character;
      this.players[0].isCourse = true;
      this.waves = this.waves.filter(w => w.isCourseShot && !['blade','bubble'].includes(w.kind));
    }
    this.enemyShots=this.shots;delete this.shots;
    this.elapsed=state.elapsed; this.collectedIds=[...state.collectedIds];this.collected=this.collectedIds.length;this.defeatedIds=[...state.defeatedIds];this.visited=new Set(state.visited);
    this.attackPresses = new Set();
    this.furthestPlatform=0;while(this.visited.has(this.furthestPlatform+1))this.furthestPlatform++;
    for(const id of this.collectedIds){const v=this.treasureViews.get(id);if(v){v.isCollected=true;v.mesh.visible=false;}}
    for(const saved of state.enemies) restoreEnemy(this.world.enemies[saved.id-1],saved);
    for(const id of state.switches){const sw=this.world.switches[id];sw.isOpen=true;this.platforms[sw.bridgeId].isEnabled=true;}
    moveCampaignPlatforms(this.world.lifts,this.elapsed);
    this.players.forEach((p,i)=>{
      const saved=state.players[i];
      const home = this.platforms[saved.safeId];
      rescue(p,home,saved.safeX,saved.safeZ ?? home.z ?? 0);p.recoveries=saved.recoveries;p.facing=saved.facing;
      if (saved.ride && this.world.field) {
        const deck=this.platforms[saved.ride.id];
        Object.assign(p,{ground:deck,x:deck.x+saved.ride.offset,y:deck.y});
      }
      if (!this.world.course && saved.balloonPosition) {
        const { x, y } = saved.balloonPosition;
        Object.assign(p, { x, y, ground: null, isGrounded: false, coyote: 0, fallPeak: y });
      }
      if(saved.protection!==undefined)p.protection=saved.protection;
      if (this.world.course) {
        const pending = this.waves.find(w=>w.isWindingUp && !w.slope);
        p.throwAt = pending ? this.elapsed - pending.age : -1;
        p.throwDirection = pending?.direction ?? p.facing;
        const home = this.platforms[saved.safeId];
        const id = this.world.course.id;
        const savedFoot = saved.painted;
        const scene = savedFoot?.scene;
        const pathTo = Number.isInteger(savedFoot?.pathTo) && savedFoot.pathTo > 0 ? savedFoot.pathTo : 0;
        const onBoard = pathTo === 0 && paintedContains(id, scene, savedFoot?.u, savedFoot?.v);
        const onPath = pathTo > 0 && isOnPaintedPath(id, scene, pathTo, savedFoot?.u, savedFoot?.v);
        const onLand = Number.isInteger(scene) && !!PAINTED_ROUTES[id]?.[scene - 1]
          && Number.isFinite(savedFoot.u) && Number.isFinite(savedFoot.v)
          && (onBoard || onPath);
        const foot = onLand ? { ...savedFoot, pathTo } : (home?.painted || this.world.start.painted);
        p.courseId = id;
        placePaintedPlayer(p, foot, home);
        if (foot?.scene >= 10) {
          const from = PAINTED_DETOURS[id]?.[foot.scene - 10]?.from;
          if (Number.isInteger(from)) p.painted.detourFrom = from;
        }
        const rung = savedFoot?.bells;
        if (rung instanceof Set || Array.isArray(rung)) p.painted.bells = new Set([...rung].filter(n => Number.isInteger(n)));
        syncPaintedCourse(this.world, p);
      }
      p.nextShot=this.elapsed+(saved.shotRemaining || 0);p.inkUntil=this.elapsed+(saved.inkRemaining || 0);
      p.nextCompanion = saved.companionRemaining ? this.elapsed + saved.companionRemaining : 0;
      p.weaponCycles={...saved.weaponCycles};p.weaponShots=Object.fromEntries(Object.entries(saved.weaponShots || {}).map(([id,value])=>[id,this.elapsed+value]));
    });
    this.cameraX = this.players.reduce((sum, p) => sum + p.x, 0) / this.players.length + Math.min(5, this.camera.right * 0.25);
    this.cameraY = this.players.reduce((sum, p) => sum + p.y, 0) / this.players.length + (this.journey.pending ? -4 : 4);
    this.snapCamera();
    this.publish('接着上次的冒险出发吧！');
  }
  snapshot() {
    this.pickups = this.pickups.filter(pickup => this.elapsed - pickup.at < 2.2);
    const anchorZ = this.world.course ? (this.players[0].z || 0) : 0;
    const project = (x, y, z = 0) => {
      const px = this.world.course ? projectX(x, z, anchorZ) : x;
      const py = this.world.course ? liftY(y, z) : y;
      const point = this.screenPoint(new THREE.Vector3(px, py, 0.5));
      return { x: (point.x + 1) * 50, y: (1 - point.y) * 50 };
    };
    const pickups = this.pickups.map(pickup => {
      const position = project(pickup.x, pickup.y, pickup.z || 0);
      return { id: pickup.id, kind: pickup.kind, points: pickup.points, x: position.x, y: position.y };
    });
    const score=campaignScore(this.world,this.collectedIds,this.defeatedIds,this.isCompleted,(this.stage || this.level).bonus);
    this.damageNumbers=this.damageNumbers.filter(hit=>this.elapsed-hit.at<1.1).slice(-24);
    const boss = bossStatus(this.world, this.elapsed);
    const common = {
      boss, bossTarget: !this.world.course && boss?.warning ? project(boss.warningX, boss.warningY) : null,
      ...score, survival: structuredClone(this.survival), skillRevision: this.adventure.revision,
      damageNumbers: this.damageNumbers.map(hit => ({...hit, ...project(hit.x,hit.y+(this.elapsed-hit.at)*1.4,hit.z||0)})),
      requiredFlowers: this.world.requiredFlowers, totalProgress: this.world.zones.length,
      defeatedIds: [...this.defeatedIds], flowers: this.collected, collectedIds: [...this.collectedIds], pickups,
      distance: this.distance, gardens: this.furthestPlatform, platform: this.furthestPlatform, seconds: Math.floor(this.elapsed),
      isCompleted: this.isCompleted, message: this.message,
      positions: this.players.map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2), recoveries: p.recoveries })),
      platforms: this.platforms.length, enemies: this.world.enemies.filter(e => !e.isDefeated).length, route: this.world.route,
    };
    if (this.world.course) return {
      ...common,
      adventure: { difficulty: this.adventure.difficulty },
      courseName: this.world.course.name,
      // 回头和从红旗续玩时跟随当前位置，打赢首领并踩到终点才算走完。
      coursePercent: this.isCompleted ? 100 : coursePaintedPercent(this.players[0]),
      rooms: { roomId: 0, courseHint: coursePaintedHint(this.world, this.players[0]) },
      rainbowSeconds: Math.ceil(this.adventure.rainbowRemaining || 0),
      pieceCount: this.claimedSupplies.filter(id => id.startsWith('piece:')).length,
    };
    const powers = upgradePower(this.adventure);
    const treasure = powers.guide ? this.world.treasures.filter(t => !this.collectedIds.includes(t.id) && Math.abs(t.x-this.players[0].x) < 35).sort((a,b) => Math.abs(a.x-this.players[0].x)-Math.abs(b.x-this.players[0].x))[0] : null;
    const paintingGuide=this.paintingGuide();
    return { ...common,
      weaponStats:Object.fromEntries(activeWeapons(this.adventure).map(id=>[id,weaponDamage(id,this.adventure.growth?.power || 0,weaponRank(this.adventure,id))])), weaponCounts:Object.fromEntries(activeWeapons(this.adventure).map(id=>[id,weaponShotCount(id,upgradePower(this.adventure,0,id))])), activeWeapons:activeWeapons(this.adventure), timedEffects:{...this.adventure.effects}, hazards:(this.world.hazards || []).filter(h=>Math.abs(h.x-this.players[0].x)<12).map(h=>({...h,...hazardState(h,this.elapsed),...project(h.x,h.y+3)})), skill:this.adventure.loadouts[0].weapon, currentWeapon:currentWeapon(this.adventure), selectedSkill:selectedSkillId(this.adventure),
      adventure: structuredClone(this.adventure), pendingReward: this.journey.pending ? structuredClone(this.journey.pending) : null,
      busyAttacks: [...new Set([...this.adventure.magic.active.map(effect => effect.id), ...this.waves.map(attackSource)])],
      pendingLifeLoot:this.combatLoot?.pendingId??null,
      pendingLifeSkill:this.combatLoot?.drops.find(drop=>drop.enemyId===this.combatLoot?.pendingId)?.skill??null,
      rooms: this.roomSnapshot(),
      enemyGuide: this.players[0].safe?.isCave ? null : roomEnemyGuide(this.world, this.roomState, this.players[0], project, this.difficulty.isExtraWave, { width: this.host.clientWidth, height: this.host.clientHeight }),
      guide: treasure ? { ...project(treasure.x, treasure.y), direction: treasure.x < this.players[0].x ? '左边有宝物' : '右边有宝物' } : null,
      painting: this.paintingSnapshot(),
      paintingGuide: paintingGuide ? { ...project(paintingGuide.x, paintingGuide.y), direction: paintingGuide.direction } : null,
    };
  }
  publish(message) {
    if (message) { this.message = message; this.messageUntil = this.elapsed + (this.world.course ? 1.8 : 5); }
    else if (this.elapsed > this.messageUntil) this.message = '';
    this.callbacks.onUpdate(this.snapshot());
  }
  animate(time) {
    if (this.isDisposed) return;
    this.clock ??= createFrameClock({ maxCatchUpMs: 60 });
    const delta = Math.min(this.clock.delta(time) / 1000, 0.06);
    if (this.isReady) {
      if (!this.isPaused) {
        this.accumulator += delta;
        while (this.accumulator >= STEP && !this.isPaused) { this.elapsed += STEP; this.tick(); this.accumulator -= STEP; }
      }
      this.updateCamera(delta);
      for(const drop of this.combatLoot.drops) {
        let view=this.lootViews.get(drop.enemyId);
        const point=lootPosition(this.world,drop);
        if(!view){view=this.sprite(this.lifeMaterial,point.x,point.y,1.2,1.65);this.lootViews.set(drop.enemyId,view);}
        view.visible=drop.choice===null;view.position.set(point.x,point.y+(this.isReducedMotion?0:Math.sin(this.elapsed*2.5)*.15),1);
      }
      if (this.courseView) {
        const { right, bottom } = this.courseLens.camera;
        const width = Math.max(right * 2 + 1, (1 - bottom * 2) * 16/9);
        this.backdrops[0].position.set(this.cameraX, this.cameraY, -18);
        this.backdrops[0].scale.set(width, width * 9/16, 1);
        this.courseView.update();
        if (this.paintedView && this.players[0].painted) {
          this.paintedView.show(this.world.course.id, this.players[0].painted.scene);
          this.paintedView.update(this);
        }
      } else this.backdrops.forEach(mesh => { mesh.position.x = this.cameraX; mesh.position.y=this.cameraY-(this.world.valley ? .55 : this.isNewLandscape ? 2 : 1); const aspect=mesh.material.map.image.width/mesh.material.map.image.height;const width=this.isNewLandscape ? Math.max(this.camera.right*2+1,(this.camera.top*2+1)*aspect) : Math.max(44,this.camera.right*2+8,(this.camera.top*2+8)*aspect);mesh.scale.set(width,width/aspect,1); });
      const isInCave = !!this.players[0].safe?.isCave;
      const caveId = this.players[0].safe?.caveId;
      for (const item of this.world.supplies) {
        if (item.kind !== 'hotAirBalloon') continue;
        const view = this.supplyViews.get(item.id);
        view.visible = !isInCave && this.platforms[item.platformId].roomId === this.roomState.roomId && !this.claimedSupplies.includes(item.id);
        if (view.visible && !this.isReducedMotion && !this.world.course) view.position.y = item.y + Math.sin(this.elapsed * 2.4) * .12;
      }
      for (const mesh of this.backdrops) mesh.visible = !isInCave && !this.world.course;
      const anchorZ = this.world.course ? (this.players[0].z || 0) : 0;
      for (const p of this.platforms) {const view=this.platformViews.get(p.id);if(this.world.course){placeAt(view,p.x,p.y,p.z,anchorZ);view.rotation.z=0;}else{view.position.set(p.x,p.y,0);view.rotation.z=Math.atan(p.slope || 0);}if(p.collapseAt!==undefined&&this.elapsed<p.collapseAt)view.position.y+=Math.sin(this.elapsed*40)*.04;view.visible=!this.world.course && !!p.isCave===isInCave && p.caveId===caveId && p.isEnabled!==false && Math.abs(p.x-this.cameraX)<this.camera.right+p.width/2+12 && Math.abs(p.y-this.cameraY)<this.camera.top+(this.world.course?18:12);}
      if (this.world.course) {
        for (const marker of this.courseMarkers || []) {
          const platform = this.platforms[marker.platformId];
          const spot = platform?.painted;
          if (!spot) { marker.mesh.visible = false; continue; }
          const home = paintWorld(this.world.course.id, spot.scene, spot.u, spot.v);
          marker.mesh.position.set(home.x, home.y + 1.1, 0.9);
          marker.mesh.visible = Math.abs(home.x - this.cameraX) < this.camera.right + 8
            && Math.abs(home.y - this.cameraY) < this.camera.top + 8;
        }
        for (const supply of this.world.supplies || []) {
          const view = this.supplyViews.get(supply.id);
          if (!view) continue;
          view.visible = !this.claimedSupplies.includes(supply.id);
          const bob = supply.kind === 'hotAirBalloon' && view.visible && !this.isReducedMotion ? Math.sin(this.elapsed * 2.4) * .12 : 0;
          placeAt(view, supply.x, supply.y + bob, supply.z, anchorZ, 0.7);
        }
      }
      this.traversalViews?.update(this.roomState.roomId, this.players[0], this.cameraX, this.cameraY, this.camera);
      if (this.netViews) for (const update of this.netViews) update();
      for (const hazard of this.world.hazards) {
        const { group, mesh, exhaust } = this.hazardViews.get(hazard.id);
        const floor=this.platforms[hazard.platformId];
        group.visible = !hazard.isBroken && floor.roomId===this.roomState.roomId && floor.caveId===caveId && Math.abs(hazard.x-this.cameraX)<this.camera.right+6;
        if (exhaust) exhaust.visible=false;
        if (this.world.course) placeAt(group, hazard.x, hazard.y + (hazard.kind === 'pendulum' ? hazard.length + 1 : 0), hazard.z, anchorZ, 0.55);
        if (!group.visible || hazard.kind === 'block') continue;
        const state = hazardState(hazard, this.elapsed);
        if (exhaust && state.isActive) {
          exhaust.visible=true;
          exhaust.material.uniforms.clock.value = this.isReducedMotion ? .8 : this.elapsed;
        }
        if (hazard.kind === 'pendulum') group.rotation.z = state.angle;
        else if (hazard.kind === 'icicle') {
          group.visible = state.isWarning || state.isActive;
          group.position.y = state.y;
        } else {
          mesh.scale.y = (hazard.kind === 'thorns' ? 1.35 : 2.8) * (state.isActive ? 1 : state.isWarning ? .45 : .12);
          mesh.position.y = mesh.scale.y / 2;
          mesh.material.opacity = state.isActive ? 1 : .5;
        }
        mesh.material.color.set(state.isWarning ? '#ffd367' : '#ffffff');
        if (this.world.course) {
          const y = hazard.kind === 'icicle' ? group.position.y : hazard.y + (hazard.kind === 'pendulum' ? hazard.length + 1 : 0);
          placeAt(group, hazard.x, y, hazard.z, this.players[0].z || 0, 0.55);
        }
      }
      for (const [spring,mesh] of this.springViews) {
        if (mesh.userData.pressedAt===undefined) continue;
        const age=this.elapsed-mesh.userData.pressedAt;
        const rebound=this.isReducedMotion ? (age<.18?-.5:0) : age<.5 ? -Math.cos(age*16)*Math.exp(-age*6)*.75 : 0;
        mesh.scale.y=1.45+rebound;mesh.position.y=spring.y+.42+rebound/2;
        if(age>=.5) delete mesh.userData.pressedAt;
      }
      for (const sw of this.world.switches) {
        const pad=this.switchViews.get(sw.id);
        pad.material.color.set(sw.isOpen ? '#b6f4a2' : '#ffffff');
        pad.scale.y=sw.isOpen?.27:.55;pad.position.y=sw.y+(sw.isOpen?.04:.18);
      }
      this.skillEffects.update(this.waves,this.players,this.elapsed,this.cameraX,this.camera.right,
        this.world.course ? ['blade'] : [this.waves[0]?.firingWeapon || currentWeapon(this.adventure)]);
      this.skillEffects.updateMagic(this.adventure.magic?.active || []);
      for(const supply of this.world.supplies || [])if(supply.bossId)this.supplyViews.get(supply.id).visible=!this.claimedSupplies.includes(supply.id)&&this.world.enemies[supply.bossId-1].isDefeated;
      for (const [shot, view] of this.enemyShotViews) if (!this.enemyShots.includes(shot)) { this.scene.remove(view); this.enemyShotViews.delete(shot); }
      for (const shot of this.enemyShots) {
        if (!this.enemyShotViews.has(shot)) this.enemyShotViews.set(shot, this.sprite(this.enemyShotMaterials[shot.image] || (shot.kind === 'bubble' ? this.skillEffects.materials.bubble : this.starMaterial), shot.x, shot.y, shot.size || .7, shot.size || .7, 1.5));
        const view=this.enemyShotViews.get(shot);
        if (this.world.course) placeAt(view, shot.x, shot.y, shot.z, anchorZ, 0.35);
        else view.position.set(shot.x, shot.y, 1.5);
        if(shot.bossId&&!this.isReducedMotion)view.rotation.z=shot.kind==='vine'?Math.sin(shot.age*12)*.1:shot.age*3;
      }
      // 钟、首领和弱点都在人物后方，顶钟和滑索交会时也能看到手脚。
      const inArena = this.world.course && currentBoss(this.world);
      this.players.forEach((player, index) => {
        const mesh = this.playerViews[index], size = CHARACTERS[this.survival.character].height * (this.world.course ? COURSE_PLAYER_SCALE : 1);
        if (this.adventure.effects?.hotAirBalloon && !player.crawl) {
          const height = size * 2.6;
          this.ridingBalloon ??= this.sprite(this.balloonMaterial, player.x, player.y, 1, 1, .82);
          this.ridingBalloon.visible = true;
          this.ridingBalloon.scale.set(height * 2 / 3, height, 1);
          this.ridingBalloon.position.set(player.x, player.y + height / 2 - .15, .82);
          this.ridingBalloon.rotation.z = this.isReducedMotion ? 0 : Math.sin(this.elapsed * 2) * .012 - player.vx * .006;
        } else if (this.ridingBalloon) this.ridingBalloon.visible = false;
        const reaching = player.gliding || player.flight || player.vine;
        const poseName = player.crawl ? 'crawl' : player.grip || reaching ? 'climb' : null;
        const pose = poseName && this.traversalMaterials[`${this.survival.character}-${poseName}`];
        const height = size * (player.crawl ? .6 : player.grip ? .93 : 1);
        const width = pose ? height * pose.map.image.width / pose.map.image.height : size;
        const gripOffset = player.grip && !player.grip.point.side ? width * .37 * player.facing : 0;
        const depth = inArena ? 1.45 : 0.6 + index * 0.2;
        if (this.world.course) { mesh.position.set(player.x, player.y + height * (pose ? .49 : .43), 1.2); mesh.renderOrder = 6; }
        else mesh.position.set(player.x - gripOffset, player.y + height * (pose ? .49 : .43), depth);
        mesh.rotation.z = !this.isReducedMotion && !this.isPaused && player.grip && (player.grip.isMoving || player.grip.move) ? Math.sin(this.elapsed * 14) * .045 * player.facing : !this.isReducedMotion && !this.isPaused && player.isGrounded ? Math.sin(this.elapsed * 16) * Math.abs(player.vx) * 0.006 : 0;
        if (!this.isReducedMotion && reaching) mesh.rotation.z = player.gliding ? -.013 * player.vx : -.028 * player.vx;
        if (player.vine) mesh.rotation.z = player.angle * .46;
        if (player.sand) mesh.rotation.z = -1.1;
        const isAttacking = player.rope || this.elapsed < (player.attackUntil || 0);
        mesh.material=pose ?? this.characterMaterials[this.survival.character][isAttacking ? 'attack' : 'standing'];
        mesh.scale.set(width * player.facing, height, 1);
        mesh.material.opacity = player.protection > 0 ? (this.isReducedMotion ? 0.65 : 0.55 + Math.sin(this.elapsed * 16) * 0.25) : 1;
        this.updateThrow?.(mesh, player, size);
      });
      const effect = this.talentEffect;
      this.talentView.visible = !!effect && this.elapsed - effect.at < 1.4;
      if (this.talentView.visible) { this.talentView.material = effect.isShield ? this.rainbowMaterial : this.flowerMaterial; this.talentView.position.set(effect.x, effect.y, 1); this.talentView.rotation.z = Math.sin(this.elapsed * 8) * 0.2; }
      for (const enemy of this.world.enemies) {
        const mesh = this.enemyViews.get(enemy.id);
        const courseMargin = this.world.course ? 8 : 3;
        const onCamera = Math.abs(enemy.x-this.cameraX)<this.camera.right+courseMargin && (!this.world.course || Math.abs(enemy.y-this.cameraY)<this.camera.top+courseMargin);
        const bossPeek = this.world.course && enemy.isBoss && !enemy.isDefeated;
        mesh.visible = (bossPeek || (!enemy.isDormant && !enemy.isHidden)) && onCamera && (!enemy.isDefeated || this.elapsed-enemy.defeatedAt<0.4);
        if(enemy.isDefeated) mesh.material=this.burstMaterial;
        mesh.material.opacity=enemy.hitUntil>this.elapsed?(enemy.isBoss?.9:.5):1;
        if (!enemy.isDefeated) mesh.material.color.set(enemy.boundUntil > this.elapsed ? '#e3b7ff' : enemy.slowUntil > this.elapsed ? '#80d6ff' : enemy.isWarning ? '#ffe47a' : '#ffffff');
        const showBar = enemy.showBar ?? (enemy.hp > 1);
        this.enemyMarkers.get(enemy.id).forEach((marker,i)=>{marker.visible=mesh.visible&&!enemy.isDefeated&&!enemy.isBoss&&(showBar || enemy.isWarning);if(this.world.course)placeAt(marker,enemy.x+(i?0.25:-0.25),enemy.y+enemy.height+0.4,enemy.z,anchorZ,1.25);else marker.position.set(enemy.x+(i?0.25:-0.25),enemy.y+enemy.height+0.4,0.6);});
        const aspect = mesh.material.map.image.width / mesh.material.map.image.height;
        mesh.scale.set(enemy.height * aspect * enemy.direction, enemy.isDefeated ? 2 : enemy.height * (!enemy.isBoss && showBar ? 1.15 : 1), 1);
        if(enemy.isBoss&&!enemy.isDefeated&&!this.isReducedMotion) {
          const cast=enemy.attackStage==='attack',warning=enemy.attackStage==='warning';
          mesh.rotation.z=warning?Math.sin(enemy.attackTime*16)*.035:cast?-enemy.direction*.1:Math.sin(enemy.elapsed*6)*.025;
          mesh.scale.y*=cast?1+Math.sin(Math.min(1,enemy.attackTime/.45)*Math.PI)*.08:1;
        }
        if (enemy.arenaKind==='mushroom') {
          mesh.rotation.z = enemy.attackStage==='weak' ? Math.PI*(this.isReducedMotion ? 1 : Math.min(1,enemy.attackTime/.68)) : 0;
        }
        if (enemy.arenaKind==='castle' && enemy.attackStage==='weak') mesh.rotation.z = 0;
        if (this.world.course) placeAt(mesh, enemy.x, enemy.y + (enemy.isDefeated ? 0.12 : enemy.height / 2), enemy.z, anchorZ, enemy.isBoss ? 0.55 : 0.4);
        else mesh.position.set(enemy.x, enemy.y + (enemy.isDefeated ? 0.12 : enemy.height / 2), enemy.isBoss ? 1 : 0.5);
      }
      this.roomViews?.update();
      for (const [id, view] of this.treasureViews) {
        const treasure = this.world.treasures.find(item => item && item.id === id);
        if (this.world.course && treasure) placeAt(view.mesh, treasure.x, treasure.y, treasure.z, anchorZ, 0.5);
        const treasureNear = Math.abs(view.mesh.position.x-this.cameraX)<this.camera.right+(this.world.course?8:3)
          && (!this.world.course || Math.abs(view.mesh.position.y-this.cameraY)<this.camera.top+8);
        view.mesh.visible=!view.isCollected && view.growingPlatform?.isEnabled !== false && treasureNear;
        if (!this.isReducedMotion && view.mesh.visible) view.mesh.rotation.z = Math.sin(this.elapsed * 2 + view.mesh.position.x) * 0.08;
      }
      if (time - (this.lastPublish || 0) > 250) { this.publish(); this.lastPublish = time; }
    }
    this.renderScene();
    this.frame = requestAnimationFrame(next => this.animate(next));
  }
  dispose() {
    this.isDisposed = true; cancelAnimationFrame(this.frame); this.abort.abort(); this.resizeObserver.disconnect();
    this.resources.forEach(resource => resource.dispose()); this.textures.forEach(texture => texture.dispose());
    this.scene.clear(); this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
