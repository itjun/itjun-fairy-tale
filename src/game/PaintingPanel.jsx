import { useEffect, useRef, useState } from 'react';
import { trapFocus } from './AdventurePanels.jsx';
import './painting.css';

// 贴画面板：上面是女儿的原画底稿，空位等着画片；下面一排是手里的画片。
// 点空位就贴上对得上的画片，选错了也不扣血、不丢片。
export function PaintingPanel({ painting, onPlace, onConvert, onClose }) {
  const root = useRef(null);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  if (!painting) return null;
  function place(holeId) {
    const result = onPlace(holeId, selected);
    if (result?.ok) { setSelected(null); setNotice(''); return; }
    if (result?.reason === 'mismatch') setNotice(`这块要的是${result.needName}的画片，画片还在手里。`);
    else if (result?.reason === 'missing') setNotice(`还没有${result.name}的画片，去打倒${result.name}就有了。`);
    else if (result?.reason === 'filled') setNotice('这里已经贴好啦。');
  }
  return <section ref={root} tabIndex={-1} className="painting-panel" role="dialog" aria-modal="true" aria-labelledby="painting-title"
    onKeyDown={event => { if (event.repeat && [' ', 'Enter'].includes(event.key)) event.preventDefault(); trapFocus(event); }}>
    <div className="painting-heading">
      <h2 id="painting-title">{painting.title}</h2>
      <p>已经补上 <b>{painting.placed}</b> / {painting.total} 块，手里还有 {painting.carrying} 片画片</p>
      <small>{painting.isComplete ? '这幅画补完啦！画册里多了一页。' : '点画上的空位就能贴上画片，贴错了不会扣血。'}</small>
    </div>
    <div className="painting-board">
      <div className="painting-stage">
        <img className="painting-paper" src={painting.source} alt={`${painting.title} 底稿`} />
        {painting.holes.map(hole => <button key={hole.id} className="painting-hole" data-filled={hole.isFilled || undefined}
          style={{ left: `${hole.x}%`, top: `${hole.y}%` }} onClick={() => place(hole.id)}
          aria-label={hole.isFilled ? `${hole.name}画片已经贴好` : `空位，需要${hole.name}画片`}>
          <img src={`./assets/${hole.image}.webp`} alt="" />
        </button>)}
      </div>
    </div>
    <div className="painting-pieces" role="group" aria-label="手里的画片">
      {painting.pieces.length ? painting.pieces.map(piece => <button key={piece.kind} className="painting-piece" aria-pressed={selected === piece.kind}
        onClick={() => { setSelected(selected === piece.kind ? null : piece.kind); setNotice(''); }}>
        <img src={`./assets/${piece.image}.webp`} alt="" /><span>{piece.name}</span><b>×{piece.count}</b>
      </button>) : <p className="painting-empty">手里还没有画片。打倒小怪，它就留下一片。</p>}
    </div>
    {notice && <p className="painting-notice" role="status">{notice}</p>}
    <footer>
      <button onClick={() => { onConvert(); setNotice(''); }}>多余的换碎片</button>
      <button className="primary-button" data-gamepad-back onClick={onClose}>关上画板</button>
    </footer>
  </section>;
}
