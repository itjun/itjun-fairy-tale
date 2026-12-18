import { useEffect, useRef } from 'react';
import { MapTrifold, Pause } from '@phosphor-icons/react';
import { mount } from './view.js';
import './campaign.css';

export default function ZombieCampaign({ isSound, onExit }) {
  const root = useRef(null);
  const exit = useRef(onExit);
  useEffect(() => {
    exit.current = onExit;
  }, [onExit]);
  useEffect(() => {
    return mount(root.current, {
      isSound,
      onExit: () => exit.current(),
    });
  }, [isSound]);
  return (
    <div className="town-campaign" ref={root}>
      <main>
        <header>
          <div className="row">
            <canvas id="face" width="256" height="256" role="img" aria-label="家人"></canvas>
            <div>
              <h1 id="name">灯火广场</h1>
              <div className="row">
                <div id="hp">
                  <div></div>
                </div>
                <small id="health">100</small>
              </div>
            </div>
          </div>
          <div id="orders">
            <img id="mark" src="./town/campaign/c0.webp" alt="" />
            <div>
              <div id="mission">守住水晶</div>
              <div id="sub">消灭所有来袭的僵尸</div>
            </div>
          </div>
          <div className="right">
            <div id="clock">
              <span id="time">03:00</span>
            </div>
            <button id="map" aria-label="全镇地图">
              <MapTrifold />
              <span>全镇</span>
            </button>
            <button id="pause" className="square" aria-label="暂停">
              <Pause />
            </button>
          </div>
        </header>
        <section id="playfield">
          <canvas id="canvas" aria-label="连通的九区地图，点地面移动，按住 J 普攻，按 K 看范围，再按 K 放大招"></canvas>
          <button id="radar" aria-label="查看九关路线">
            <canvas width="384" height="256"></canvas>
          </button>
          <div id="buffs"></div>
          <div id="notice" hidden></div>
          <div id="bossbar" hidden>
            <span></span>
            <div>
              <b></b>
            </div>
          </div>
          <div id="hint">方向键或点地面移动，跑出红圈！</div>
          <div id="aimHelp" hidden>
            <strong id="targetCount"></strong>
            <span id="aimKeys"></span>
            <button id="cancelAim">取消</button>
          </div>
          <div className="battle-actions" role="group" aria-label="战斗操作">
            <button id="way">去水晶旁</button>
            <button id="attack" aria-pressed="false">
              <img src="./assets/sister-boomerang.webp" alt="" />
              <kbd>J</kbd>
              <span>普攻</span>
            </button>
            <button id="skill">
              <kbd>K</kbd>
              <span>大招</span>
              <i></i>
            </button>
          </div>
        </section>
      </main>
      <div id="cover">
        <section id="sheet" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="title">
          <img id="avatar" src="./town/campaign/c0.webp" alt="" />
          <h2 id="title">正在铺开小镇</h2>
          <canvas id="atlas" width="1536" height="1024" hidden></canvas>
          <div id="family" hidden></div>
          <p id="detail"></p>
          <p hidden id="save-error" role="alert">
            进度没能保存，请腾出空间再试。
          </p>
          <div className="buttons"></div>
        </section>
      </div>
    </div>
  );
}
