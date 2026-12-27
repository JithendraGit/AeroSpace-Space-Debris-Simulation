import { useEffect, useRef, useState } from 'react';
import './ChatBot.css';
import { useSim } from '../state/simulationStore.js';
import { smartAnswer } from '../chat/chatLogic.js';
import { AI_URL } from '../chat/aiConfig.js';

// Sends the question plus this project's own answer and live numbers, so the AI stays grounded
async function askAI(question, level, notes, info, history) {
  const object = info && !info.dead
    ? `${info.name || 'object'}, NORAD ${info.norad}, altitude ${Math.round(info.alt)} km, speed ${info.vel.toFixed(2)} km/s` : 'none selected';
  const res = await fetch(AI_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ question, level, notes, object, history }),
  });
  if (!res.ok) throw new Error(`AI ${res.status}`);
  const { answer } = await res.json();
  if (!answer) throw new Error('empty answer');
  return answer;
}

const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const GREETING = 'Ask me anything about this project or about space debris. Select a dot and ask about it ("What is the mass of this object?"). I can also do quick math ("orbital speed at 800 km") and control the site ("show me the solar system").';

// Commands that change the site instead of asking a question.
function tryAction(q) {
  const s = q.toLowerCase(), st = useSim.getState();
  if (/(solar system|heliocentric)/.test(s) && /(show|go|open|take|switch|see|view)/.test(s)) {
    st.setView('solar'); return 'Switched to the **Solar system view**. Drag to rotate and scroll to zoom. Earth is the blue dot with the pulsing ring.';
  }
  if (/(earth view|back to earth|orbit view|show earth)/.test(s)) { st.setView('earth'); return 'Back to the **Earth view**.'; }
  if (/(guided tour|start the tour|give me a tour|walk me through)/.test(s)) { st.setTour(true); return 'Starting the **guided tour**. Use Next in the card at the top right.'; }
  if (/^\s*(pause|stop time)\b/.test(s)) { st.setPaused(true); return 'Paused.'; }
  if (/^\s*(resume|play|unpause)\b/.test(s)) { st.setPaused(false); return 'Running again.'; }
  return null;
}

function Rich({ text }) {
  return text.split('\n').map((line, i) => {
    if (line.trim() === '') return <div key={i} className="cb-gap" />;
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((p, j) => (p.startsWith('**') && p.endsWith('**') ? <b key={j}>{p.slice(2, -2)}</b> : p));
    return <div key={i} className={line.startsWith('- ') ? 'cb-li' : ''}>{parts}</div>;
  });
}

export default function ChatBot() {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState('technical');
  const [msgs, setMsgs] = useState([{ role: 'assistant', text: GREETING }]);
  const [input, setInput] = useState('');
  const [rel, setRel] = useState([]);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const info = useSim((s) => s.info);
  const endRef = useRef(null), last = useRef(null);

  useEffect(() => {
    document.body.classList.toggle('chat-open', open);
    return () => document.body.classList.remove('chat-open');
  }, [open]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, open]);
  const push = (role, text, src) => setMsgs((m) => [...m, { role, text, src }]);

  async function send(text) {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    setInput('');
    push('user', q);
    const act = tryAction(q);
    if (act) { push('assistant', act, 'action'); setRel([]); return; }
    const r = smartAnswer(q, { level, info, last: last.current });
    last.current = { q, topic: r.topic };
    setRel(r.related || []);
    if (!AI_URL) { push('assistant', r.text, r.kind); return; }
    setBusy(true);
    try {
      const history = msgs.slice(1).slice(-4).map((m) => ({ role: m.role, content: m.text.slice(0, 600) }));
      push('assistant', await askAI(q, level, r.text, info, history), 'ai');
    } catch {
      push('assistant', `${r.text}\n\n(The AI is unavailable right now, so this is the built-in answer.)`, r.kind);
    } finally { setBusy(false); }
  }

  function listen() {
    if (!SR || listening) return;
    const r = new SR();
    r.lang = 'en-US'; r.interimResults = false;
    r.onresult = (e) => send(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    setListening(true); r.start();
  }

  const clear = () => { last.current = null; setRel([]); setMsgs([{ role: 'assistant', text: GREETING }]); };
  const chips = [
    ...(info && !info.dead ? ['What is the mass of this object?', 'What is pushing on this object most?', 'How long will it stay in orbit?'] : []),
    'How does mass change the forces?', 'How does the impact model work?', 'How do I use this website?', 'What is real and what is approximate?',
  ];

  return (
    <>
      <button className="cb-fab" onClick={() => setOpen((o) => !o)} aria-label="Open project assistant">{open ? '×' : '✦ Ask AI'}</button>
      {open && (
        <div className="cb-panel" role="dialog" aria-label="Project assistant">
          <div className="cb-head">
            <b>Project assistant</b>
            <span className="cb-badge on">{AI_URL ? 'AI · can make mistakes' : 'Offline answers'}</span>
          </div>
          <div className="cb-modes">
            <button className={level === 'simple' ? 'sel' : ''} onClick={() => setLevel('simple')}>Simple</button>
            <button className={level === 'technical' ? 'sel' : ''} onClick={() => setLevel('technical')}>Technical</button>
            <span className="cb-sep" />
            <button onClick={clear}>Clear</button>
          </div>
          <div className="cb-log">
            {msgs.map((m, i) => (<div key={i} className={'cb-msg ' + m.role}><Rich text={m.text} /></div>))}
            {rel.length > 0 && (
              <div className="cb-rel">
                <small>Related:</small>
                {rel.map((t) => <button key={t} onClick={() => send(`Tell me about: ${t}`)}>{t}</button>)}
              </div>
            )}
            {busy && <div className="cb-msg assistant">Thinking...</div>}
            <div ref={endRef} />
          </div>
          <div className="cb-chips">
            {msgs.length === 1 && chips.slice(0, 3).map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
          </div>
          <div className="cb-input">
            <input value={input} placeholder="Ask a question..." onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') send(); }} />
            {SR && <button onClick={listen} className={listening ? 'cb-mic on' : 'cb-mic'}>{listening ? '...' : 'Mic'}</button>}
            <button onClick={() => send()}>Send</button>
          </div>
        </div>
      )}
    </>
  );
}