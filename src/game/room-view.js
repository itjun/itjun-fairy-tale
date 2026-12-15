import { addFieldViews } from './field-views.js';
import { addStoryViews } from './story-views.js';
import { addValleyViews } from './flower-valley-view.js';
import { addForestViews } from './forest-view.js';
import * as THREE from 'three';
import { DOOR_REWARDS, TILE_COLORS, doorPosition, spotPosition } from '../../shared/room-world.js';
import { ELITE_TRAITS } from '../../shared/monster-roles.js';
import { SHOP_ITEMS } from './room-rewards.js';
import { currentRoom, dropPosition, isRoomCleared, isStallSold, encounterBarrier } from './rooms.js';
import { BOARD_CANVAS, BOARD_FRAME, BOARD_WORLD, boardSpot, paintingForTheme } from './painting.js';
import { MONSTERS } from '../../shared/adventure-catalog.js';

const FONT = 'GardenHand, "Kaiti SC", "KaiTi", sans-serif';
const CARD_FACES = ['collectible-heart', 'collectible-star', 'collectible-rainbow'];
export const ROOM_IMAGES = ['boss-gate', 'boss-chest', 'supply-medkit', ...CARD_FACES, ...Object.values(DOOR_REWARDS).map(item => item.image), ...Object.values(SHOP_ITEMS).map(item => item.image)];

// 门牌、摊位牌、精英名字都画在场景里的纸片上，跟着镜头走，不会和画面错位。
export class RoomViews {
  constructor(engine) {
    this.engine = engine;
    this.items = [];
    const world = engine.world;
    if (world.field) addFieldViews(this);
    if (world.forest) addForestViews(this);
    if (world.valley) addValleyViews(this);
    if (world.expedition) addStoryViews(this);
    for (const door of world.doors) {
      const spot = doorPosition(world, door);
      const gate = engine.sprite(engine.material(engine.bossGateMaterial.clone()), spot.x, spot.y + 1.7, 3.3, 3.3, -0.3);
      const glow = this.glow(spot.x, spot.y + 1.7);
      // 两扇门长得一样，不写字。能进去的时候才发光，跳上去就进。
      this.items.push({ roomId: door.roomId, update: (state, isCurrent) => {
        const home = world.rooms[door.roomId];
        const isWaiting = DOOR_REWARDS[home.reward]?.isChoice && !engine.journey.claimed.includes(`room:${engine.levelKey}:${home.id}`);
        const isOpen = isCurrent && isRoomCleared(state) && !isWaiting;
        gate.visible = isCurrent;
        glow.visible = isOpen;
        gate.material.color.set(isOpen ? '#fff6c2' : '#6e675e');
        const pulse = isOpen && !engine.isReducedMotion ? 1 + Math.sin(engine.elapsed * 5) * 0.08 : 1;
        gate.scale.set(3.3 * pulse, 3.3 * pulse, 1);
        glow.scale.set(5.4 * pulse, 5.4 * pulse, 1);
        glow.material.opacity = isOpen ? 0.55 + (pulse - 1) * 2 : 0;
      } });
    }
    for (const room of world.rooms) {
      // 2026-12-11：取消每间房门口的大画板（画报），不再挡路。
      for (const encounter of room.encounters || []) this.addBarrier(room, encounter);
      const spot = dropPosition(world, room);
      if (room.reward && !DOOR_REWARDS[room.reward].isChoice) {
        const drop = engine.sprite(engine.spriteMaterial(DOOR_REWARDS[room.reward].image), spot.x, spot.y, 1.5, 1.5, 0.7);
        this.items.push({ roomId: room.id, update: (state, isCurrent) => {
          drop.visible = isCurrent && state.drops.some(item => item.roomId === room.id && !item.isTaken);
          drop.position.y = spot.y + (engine.isReducedMotion ? 0 : Math.sin(engine.elapsed * 2.5) * 0.15);
        } });
      }
      if (room.kind === 'puzzle') this.addPuzzle(room, spot);
      for (const stall of room.stalls || []) this.addStall(room, stall);
    }
    for (const enemy of world.enemies.filter(item => item.trait)) {
      const name = ELITE_TRAITS[enemy.trait].name;
      const sign = this.paper(enemy.x, enemy.y, world.course ? 3.8 : 2.6, 0.9, world.course ? 304 : 208, 72);
      sign.draw('trait', (context, width) => this.text(context, world.course ? `精英 · ${name}` : name, width / 2, 50, 40, '#a0465f'));
      this.items.push({ roomId: enemy.roomId, update: (state, isCurrent) => {
        sign.mesh.visible = isCurrent && !enemy.isDormant && !enemy.isDefeated && !enemy.isHidden;
        sign.mesh.position.set(enemy.x, enemy.y + enemy.height + 1.3, 1.2);
        // 带盾的精英，盾还在时整只发蓝。
        if (enemy.hasShell && !enemy.isDefeated) engine.enemyViews.get(enemy.id).material.color.set('#9fd8ff');
      } });
    }
  }
  // 画板：每间房门口摆一块，底稿是女儿的原画，空位等着画片。
  addPaintingBoard(room) {
    const engine = this.engine, world = engine.world;
    const painting = paintingForTheme(world.themeId);
    const board = boardSpot(world, room.id);
    if (!painting || !board || !engine.paintingTexture) return;
    const platform = world.platforms[board.platformId];
    if (!platform || platform.isMoving || platform.isEnabled === false) return;
    const canvas = document.createElement('canvas');
    canvas.width = BOARD_CANVAS.width; canvas.height = BOARD_CANVAS.height;
    const context = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    engine.textures.push(texture);
    // 画板摆在角色后面，孩子走过去时角色不会被挡住。
    const mesh = engine.sprite(engine.material(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })), board.x, board.y + BOARD_WORLD.height / 2 - 0.15, BOARD_WORLD.width, BOARD_WORLD.height, -0.35);
    let drawn = null;
    this.items.push({ roomId: room.id, update: (state, isCurrent) => {
      mesh.visible = isCurrent;
      if (!isCurrent) return;
      const placed = engine.adventure.paintings?.[world.themeId]?.placed || {};
      const key = Object.values(placed).join(',');
      if (key === drawn) return;
      drawn = key;
      this.drawPaintingBoard(context, painting, placed);
      texture.needsUpdate = true;
    } });
  }
  drawPaintingBoard(context, painting, placed) {
    const { width, height } = BOARD_CANVAS, frame = BOARD_FRAME;
    context.clearRect(0, 0, width, height);
    context.lineCap = 'round'; context.strokeStyle = '#a9743c'; context.lineWidth = 18;
    context.beginPath();
    context.moveTo(frame.x + frame.width * 0.24, frame.y + frame.height - 4);
    context.lineTo(frame.x + frame.width * 0.13, height - 14);
    context.moveTo(frame.x + frame.width * 0.76, frame.y + frame.height - 4);
    context.lineTo(frame.x + frame.width * 0.87, height - 14);
    context.stroke();
    context.drawImage(this.engine.paintingTexture.image, frame.x, frame.y, frame.width, frame.height);
    for (const hole of painting.holes) {
      const px = frame.x + (hole.x / 100) * frame.width;
      const py = frame.y + (hole.y / 100) * frame.height;
      const kind = placed[hole.id];
      if (kind) {
        const image = this.engine.textureFor(MONSTERS[kind].image)?.image;
        if (image) context.drawImage(image, px - 46, py - 46, 92, 92);
        continue;
      }
      context.beginPath(); context.arc(px, py, 42, 0, Math.PI * 2);
      context.setLineDash([12, 9]); context.lineWidth = 7; context.strokeStyle = '#fffdf2d0'; context.stroke();
      context.setLineDash([]); context.lineWidth = 3; context.strokeStyle = '#6b5a45aa'; context.stroke();
    }
    context.lineWidth = 14; context.strokeStyle = '#a9743c';
    context.strokeRect(frame.x - 7, frame.y - 7, frame.width + 14, frame.height + 14);
  }
  addBarrier(room, encounter) {
    const engine = this.engine, floor = engine.world.platforms[encounter.endId];
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 576;
    const context = canvas.getContext('2d');
    context.lineCap = 'round'; context.lineWidth = 12;
    for (const [offset, color] of [[0, '#c88ba6'], [2, '#e6b1c4']]) {
      context.strokeStyle = color; context.beginPath();
      context.moveTo(28 + offset, 562); context.lineTo(32 + offset, 18);
      context.moveTo(100 + offset, 562); context.lineTo(96 + offset, 18);
      for (let y = 38; y < 490; y += 94) {
        context.moveTo(28, y); context.lineTo(100, y + 74);
        context.moveTo(100, y); context.lineTo(28, y + 74);
      }
      context.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; engine.textures.push(texture);
    const mesh = engine.sprite(engine.material(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })), floor.x + 2, floor.y + 4.5, 2, 9, 0.7);
    this.items.push({ roomId: room.id, update: (state, isCurrent) => {
      mesh.visible = isCurrent && encounterBarrier(engine.world, state, engine.difficulty.isExtraWave)?.endId === encounter.endId;
    } });
  }
  addPuzzle(room, chestSpot) {
    const engine = this.engine, world = engine.world, puzzle = room.puzzle;
    const chest = engine.sprite(engine.bossChestMaterial, chestSpot.x, chestSpot.y - 0.2, 2.4, 1.85, 0.6);
    this.items.push({ roomId: room.id, update: (state, isCurrent) => { chest.visible = isCurrent && !isRoomCleared(state, room.id); } });
    if (puzzle.kind === 'tiles') {
      const floor = world.platforms[room.floorId];
      const sign = this.paper(floor.x, floor.y + 6.6, 7, 1.9, 560, 152);
      const pads = puzzle.tiles.map(tile => {
        const platform = world.platforms[tile.platformId];
        const material = engine.material(new THREE.MeshBasicMaterial({ color: TILE_COLORS[tile.color], transparent: true }));
        return { tile, mesh: engine.sprite(material, platform.x, platform.y + 0.22, platform.width - 0.3, 0.5, 0.8) };
      });
      this.items.push({ roomId: room.id, update: (state, isCurrent) => {
        const step = isRoomCleared(state, room.id) ? puzzle.order.length : isCurrent ? state.puzzle.step : 0;
        sign.mesh.visible = isCurrent;
        for (const pad of pads) {
          pad.mesh.visible = isCurrent;
          const isLatched=puzzle.order.indexOf(pad.tile.color)<step;
          const isPressed=isLatched || isCurrent && engine.players[0].ground?.id===pad.tile.platformId;
          pad.mesh.material.opacity=isLatched ? 1 : .55;
          pad.mesh.scale.y=isPressed ? .2 : .5;
          pad.mesh.position.y=world.platforms[pad.tile.platformId].y+pad.mesh.scale.y/2-.03;
        }
        sign.draw(`${step}`, context => {
          this.text(context, '按顺序踩', 96, 92, 38);
          puzzle.order.forEach((color, index) => {
            const x = 220 + index * 84;
            context.beginPath(); context.arc(x, 76, 30, 0, Math.PI * 2);
            context.fillStyle = TILE_COLORS[color]; context.fill();
            context.lineWidth = 5; context.strokeStyle = '#5c4a3a'; context.stroke();
            this.text(context, index < step ? '✓' : `${index + 1}`, x, 90, 36, '#ffffff');
          });
        });
      } });
    }
    if (puzzle.kind === 'cards') {
      // 牌子立在台面上，牌顶正好落在 spot.y：孩子跳起来头顶到牌面才能翻。
      const CARD_WIDTH = 1.5, CARD_HEIGHT = 2.8;
      const cards = puzzle.cards.map((card, index) => {
        const spot = spotPosition(world, card);
        const platform = world.platforms[card.platformId];
        // 牌子排在角色后面，孩子走到牌前时不会被牌挡住。
        return { index, face: card.face, sign: this.paper(spot.x, platform.y + CARD_HEIGHT / 2, CARD_WIDTH, CARD_HEIGHT, 120, 224, .45) };
      });
      this.items.push({ roomId: room.id, update: (state, isCurrent) => {
        const isDone = isRoomCleared(state, room.id);
        for (const card of cards) {
          card.sign.mesh.visible = isCurrent;
          const isMatched = isDone || isCurrent && state.puzzle.matched.includes(card.index), isOpen = isMatched || isCurrent && state.puzzle.open.includes(card.index);
          if(isCurrent && card.wasOpen!==undefined && card.wasOpen!==isOpen) card.turnedAt=engine.elapsed;
          card.wasOpen=isCurrent?isOpen:undefined;
          const turn=engine.elapsed-(card.turnedAt??-1);
          card.sign.mesh.scale.x=CARD_WIDTH*(engine.isReducedMotion || turn>=.24 ? 1 : .15+.85*Math.abs(Math.cos(Math.PI*turn/.24)));
          card.sign.draw(`${isOpen}:${isMatched}`, (context, width, height) => {
            if (isOpen) context.drawImage(engine.textureFor(CARD_FACES[card.face]).image, 14, 14, width - 28, width - 28);
            else this.text(context, '？', width / 2, 84, 72, '#b98a5a');
            // 牌下画一个向上的箭头，告诉孩子要跳起来顶。
            context.beginPath();
            context.moveTo(width / 2 - 30, height - 36);
            context.lineTo(width / 2, height - 92);
            context.lineTo(width / 2 + 30, height - 36);
            context.closePath();
            context.fillStyle = '#e08aa6'; context.fill();
            context.lineWidth = 6; context.strokeStyle = '#6b5a45'; context.stroke();
            if (isMatched) { context.lineWidth = 10; context.strokeStyle = '#7fb069'; context.strokeRect(8, 8, width - 16, height - 16); }
          });
        }
      } });
    }
    if (puzzle.kind === 'keys') {
      const keys = puzzle.keys.map((key, index) => {
        const spot = spotPosition(world, key);
        const material = engine.material(engine.starMaterial.clone());
        material.color.set('#ffd84d');
        return { index, spot, mesh: engine.sprite(material, spot.x, spot.y, 1.4, 1.4, 0.7) };
      });
      this.items.push({ roomId: room.id, update: (state, isCurrent) => {
        for (const key of keys) {
          key.mesh.visible = isCurrent && !isRoomCleared(state, room.id) && !state.puzzle.found.includes(key.index);
          key.mesh.rotation.z = engine.isReducedMotion ? 0 : Math.sin(engine.elapsed * 3 + key.index) * 0.25;
        }
      } });
    }
  }
  addStall(room, stall) {
    const engine = this.engine, item = SHOP_ITEMS[stall.id], spot = spotPosition(engine.world, stall);
    const goods = engine.sprite(engine.spriteMaterial(item.image), spot.x, spot.y + 1.2, 1.7, 1.7, 0.4);
    const sign = this.paper(spot.x, spot.y + 3.2, 3.6, 1.6, 324, 144);
    this.items.push({ roomId: room.id, update: (state, isCurrent) => {
      goods.visible = sign.mesh.visible = isCurrent;
      if (!isCurrent) return;
      const isSold = isStallSold(state, stall);
      goods.material.opacity = isSold ? 0.3 : 1;
      sign.draw(`${isSold}`, (context, width) => {
        this.text(context, item.name, width / 2, 58, 44);
        this.text(context, isSold ? '卖完了' : `${item.price} 片碎片`, width / 2, 112, 36, isSold ? '#a09482' : '#8a6a4c');
      });
    } });
  }
  glow(x, y) {
    const engine = this.engine, canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255, 236, 140, 0.95)');
    gradient.addColorStop(1, 'rgba(255, 236, 140, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    engine.textures.push(texture);
    const mesh = engine.sprite(engine.material(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })), x, y, 5.4, 5.4, -0.45);
    mesh.visible = false;
    return mesh;
  }
  text(context, value, x, y, size, color = '#5c4a3a', align = 'center') {
    context.font = `${size}px ${FONT}`;
    context.textAlign = align;
    context.fillStyle = color;
    context.fillText(value, x, y);
  }
  // 一张彩笔描边的小纸片。draw 只在内容变了的时候重画。
  paper(x, y, width, height, pixelWidth, pixelHeight, z = 1.1) {
    const engine = this.engine, canvas = document.createElement('canvas');
    canvas.width = pixelWidth; canvas.height = pixelHeight;
    const context = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    engine.textures.push(texture);
    const mesh = engine.sprite(engine.material(new THREE.MeshBasicMaterial({ map: texture, transparent: true })), x, y, width, height, z);
    let drawn = null;
    return { mesh, draw(key, paint) {
      if (drawn === key) return;
      drawn = key;
      context.clearRect(0, 0, pixelWidth, pixelHeight);
      context.beginPath(); context.roundRect(5, 5, pixelWidth - 10, pixelHeight - 10, 22);
      context.fillStyle = '#fffaf0'; context.fill();
      context.lineWidth = 6; context.strokeStyle = '#6b5a45'; context.stroke();
      paint(context, pixelWidth, pixelHeight);
      texture.needsUpdate = true;
    } };
  }
  update() {
    const state = this.engine.roomState, room = currentRoom(this.engine.world, state);
    for (const item of this.items) item.update(state, item.roomId === room.id);
  }
}
