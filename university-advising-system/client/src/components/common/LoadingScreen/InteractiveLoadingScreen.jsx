// import React, { useCallback, useEffect, useRef, useState } from 'react';
// import './interactiveLoadingScreen.css';

// const MODES = [
//   { id: 'bubbles', label: 'Bubble Pop' },
//   { id: 'snake', label: 'Mini Snake' },
//   { id: 'target', label: 'Target Tap' },
// ];

// const GRID_COLS = 16;
// const GRID_ROWS = 8;

// const randomFood = (snake) => {
//   const occupied = new Set(snake.map((seg) => `${seg.x},${seg.y}`));
//   let spot = { x: 10, y: 4 };
//   for (let i = 0; i < 40; i += 1) {
//     const x = Math.floor(Math.random() * GRID_COLS);
//     const y = Math.floor(Math.random() * GRID_ROWS);
//     if (!occupied.has(`${x},${y}`)) {
//       spot = { x, y };
//       break;
//     }
//   }
//   return spot;
// };

// export default function InteractiveLoadingScreen({
//   isReady = false,
//   onSkip,
//   label = 'Loading…',
//   defaultMode = 'bubbles',
// }) {
//   const [mode, setMode] = useState(defaultMode);
//   const [score, setScore] = useState(0);

//   // Bubble Pop state
//   const arenaRef = useRef(null);
//   const [bubbles, setBubbles] = useState(() =>
//     Array.from({ length: 6 }, (_, idx) => ({
//       id: idx,
//       xPct: 14 + idx * 14,
//       yPct: 25 + (idx % 3) * 22,
//       size: 22 + (idx % 3) * 6,
//       speed: 0.35 + (idx % 3) * 0.14,
//     }))
//   );

//   // Mini Snake state
//   const dirRef = useRef({ x: 1, y: 0 });
//   const [snake, setSnake] = useState([
//     { x: 4, y: 4 },
//     { x: 3, y: 4 },
//     { x: 2, y: 4 },
//   ]);
//   const [food, setFood] = useState({ x: 11, y: 4 });

//   // Target Tap state
//   const [target, setTarget] = useState({ xPct: 50, yPct: 50, keyId: 1 });

//   // Keyboard shortcut to skip once content is ready
//   useEffect(() => {
//     if (!isReady || !onSkip) return undefined;
//     const handleKeyDown = (event) => {
//       if (event.key === 'Enter' || event.key === ' ') {
//         const tag = event.target?.tagName;
//         if (tag !== 'BUTTON' && tag !== 'INPUT') {
//           event.preventDefault();
//           onSkip();
//         }
//       }
//     };
//     window.addEventListener('keydown', handleKeyDown);
//     return () => window.removeEventListener('keydown', handleKeyDown);
//   }, [isReady, onSkip]);

//   // Bubble motion loop
//   useEffect(() => {
//     if (mode !== 'bubbles') return undefined;
//     let rafId;
//     const step = () => {
//       setBubbles((prev) =>
//         prev.map((b) => {
//           const nextY = b.yPct - b.speed;
//           if (nextY < -14) {
//             return {
//               ...b,
//               xPct: 10 + Math.random() * 80,
//               yPct: 110,
//               speed: 0.32 + Math.random() * 0.35,
//             };
//           }
//           return { ...b, yPct: nextY };
//         })
//       );
//       rafId = window.requestAnimationFrame(step);
//     };
//     rafId = window.requestAnimationFrame(step);
//     return () => window.cancelAnimationFrame(rafId);
//   }, [mode]);

//   const popBubble = (id) => {
//     setScore((s) => s + 1);
//     setBubbles((prev) =>
//       prev.map((b) =>
//         b.id === id
//           ? {
//               ...b,
//               xPct: 10 + Math.random() * 80,
//               yPct: 108,
//               speed: 0.35 + Math.random() * 0.35,
//             }
//           : b
//       )
//     );
//   };

//   // Mini Snake controls & tick
//   const setDirection = useCallback((nx, ny) => {
//     const cur = dirRef.current;
//     if (cur.x + nx === 0 && cur.y + ny === 0) return;
//     dirRef.current = { x: nx, y: ny };
//   }, []);

//   useEffect(() => {
//     if (mode !== 'snake') return undefined;
//     const onKey = (e) => {
//       if (e.key === 'ArrowUp' || e.key === 'w') setDirection(0, -1);
//       else if (e.key === 'ArrowDown' || e.key === 's') setDirection(0, 1);
//       else if (e.key === 'ArrowLeft' || e.key === 'a') setDirection(-1, 0);
//       else if (e.key === 'ArrowRight' || e.key === 'd') setDirection(1, 0);
//     };
//     window.addEventListener('keydown', onKey);
//     return () => window.removeEventListener('keydown', onKey);
//   }, [mode, setDirection]);

//   useEffect(() => {
//     if (mode !== 'snake') return undefined;
//     const timer = window.setInterval(() => {
//       setSnake((prev) => {
//         const head = prev[0];
//         const nextHead = {
//           x: (head.x + dirRef.current.x + GRID_COLS) % GRID_COLS,
//           y: (head.y + dirRef.current.y + GRID_ROWS) % GRID_ROWS,
//         };
//         const ateFood = nextHead.x === food.x && nextHead.y === food.y;
//         const nextSnake = ateFood ? [nextHead, ...prev] : [nextHead, ...prev.slice(0, -1)];
//         if (ateFood) {
//           setScore((s) => s + 1);
//           setFood(randomFood(nextSnake));
//         }
//         return nextSnake;
//       });
//     }, 150);
//     return () => window.clearInterval(timer);
//   }, [mode, food]);

//   const hitTarget = () => {
//     setScore((s) => s + 1);
//     setTarget((prev) => ({
//       xPct: 14 + Math.random() * 72,
//       yPct: 18 + Math.random() * 64,
//       keyId: prev.keyId + 1,
//     }));
//   };

//   const snakeSet = new Set(snake.map((s) => `${s.x},${s.y}`));

//   return (
//     <section className="interactive-loader" aria-live="polite" aria-label="Loading mini-game">
//       <div className="interactive-loader__header">
//         <div className="interactive-loader__status">
//           <span
//             className={`interactive-loader__spinner ${isReady ? 'interactive-loader__spinner--ready' : ''}`}
//             aria-hidden="true"
//           />
//           <span>{isReady ? 'Content ready' : label}</span>
//         </div>

//         <div className="interactive-loader__controls">
//           <div className="interactive-loader__switcher" role="group" aria-label="Choose mini-game">
//             {MODES.map((m) => (
//               <button
//                 key={m.id}
//                 type="button"
//                 className={`interactive-loader__mode-btn ${mode === m.id ? 'interactive-loader__mode-btn--active' : ''}`}
//                 onClick={() => setMode(m.id)}
//               >
//                 {m.label}
//               </button>
//             ))}
//           </div>

//           {onSkip && (
//             <button
//               type="button"
//               className="interactive-loader__skip-btn"
//               disabled={!isReady}
//               onClick={onSkip}
//             >
//               {isReady ? 'Skip to Page' : 'Preparing…'}
//             </button>
//           )}
//         </div>
//       </div>

//       <div className="interactive-loader__arena" ref={arenaRef}>
//         {mode === 'bubbles' &&
//           bubbles.map((b) => (
//             <button
//               key={b.id}
//               type="button"
//               aria-label="Pop bubble"
//               className="interactive-loader__bubble"
//               style={{
//                 left: `${b.xPct}%`,
//                 top: `${b.yPct}%`,
//                 width: `${b.size}px`,
//                 height: `${b.size}px`,
//               }}
//               onClick={() => popBubble(b.id)}
//             />
//           ))}

//         {mode === 'snake' && (
//           <div className="interactive-loader__snake-wrap">
//             <div className="interactive-loader__grid" role="img" aria-label="Mini snake grid">
//               {Array.from({ length: GRID_ROWS }, (_, y) =>
//                 Array.from({ length: GRID_COLS }, (_, x) => {
//                   const isSnake = snakeSet.has(`${x},${y}`);
//                   const isFood = food.x === x && food.y === y;
//                   return (
//                     <span
//                       key={`${x}-${y}`}
//                       className={`interactive-loader__cell ${
//                         isSnake ? 'interactive-loader__cell--snake' : ''
//                       } ${isFood ? 'interactive-loader__cell--food' : ''}`}
//                     />
//                   );
//                 })
//               )}
//             </div>

//             <div className="interactive-loader__dpad" aria-label="Snake direction pad">
//               <button
//                 type="button"
//                 aria-label="Move left"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(-1, 0)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M7 1.5L3 5l4 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//               <button
//                 type="button"
//                 aria-label="Move up"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(0, -1)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M1.5 7L5 3l3.5 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//               <button
//                 type="button"
//                 aria-label="Move down"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(0, 1)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M1.5 3L5 7l3.5-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//               <button
//                 type="button"
//                 aria-label="Move right"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(1, 0)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M3 1.5L7 5l-4 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//             </div>
//           </div>
//         )}

//         {mode === 'target' && (
//           <button
//             key={target.keyId}
//             type="button"
//             aria-label="Hit target"
//             className="interactive-loader__target"
//             style={{ left: `${target.xPct}%`, top: `${target.yPct}%` }}
//             onClick={hitTarget}
//           >
//             <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
//               <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
//               <circle cx="12" cy="12" r="3.5" fill="currentColor" />
//             </svg>
//           </button>
//         )}
//       </div>

//       <div className="interactive-loader__meta">
//         <span>
//           {mode === 'bubbles' && 'Click or tap rising circles to pop'}
//           {mode === 'snake' && 'Use arrow keys, WASD, or controls to steer'}
//           {mode === 'target' && 'Click or tap the target ring'}
//         </span>
//         <span>Score: {score}</span>
//       </div>
//     </section>
//   );
// }


// import React, { useCallback, useEffect, useRef, useState } from 'react';
// import './interactiveLoadingScreen.css';

// const MODES = [
//   { id: 'bubbles', label: 'Bubble Pop' },
//   { id: 'snake', label: 'Mini Snake' },
//   { id: 'target', label: 'Target Tap' },
// ];

// const pickRandomMode = () => MODES[Math.floor(Math.random() * MODES.length)].id;

// const GRID_COLS = 16;
// const GRID_ROWS = 8;

// const randomFood = (snake) => {
//   const occupied = new Set(snake.map((seg) => `${seg.x},${seg.y}`));
//   let spot = { x: 10, y: 4 };
//   for (let i = 0; i < 40; i += 1) {
//     const x = Math.floor(Math.random() * GRID_COLS);
//     const y = Math.floor(Math.random() * GRID_ROWS);
//     if (!occupied.has(`${x},${y}`)) {
//       spot = { x, y };
//       break;
//     }
//   }
//   return spot;
// };

// export default function InteractiveLoadingScreen({
//   isReady = false,
//   onSkip,
//   label = 'Loading…',
// }) {
//   const [mode, setMode] = useState(pickRandomMode);
//   const [score, setScore] = useState(0);
//   const [progress, setProgress] = useState(0.15);

//   // Advance progress toward 90% while loading, then finish at 100% (1) when ready
//   useEffect(() => {
//     if (isReady) {
//       setProgress(1);
//       return undefined;
//     }
//     const timer = window.setInterval(() => {
//       setProgress((prev) => {
//         if (prev >= 0.9) return prev;
//         return Math.min(0.9, Number((prev + (0.9 - prev) * 0.22).toFixed(3)));
//       });
//     }, 220);
//     return () => window.clearInterval(timer);
//   }, [isReady]);

//   // Bubble Pop state
//   const [bubbles, setBubbles] = useState(() =>
//     Array.from({ length: 6 }, (_, idx) => ({
//       id: idx,
//       xPct: 14 + idx * 14,
//       yPct: 25 + (idx % 3) * 22,
//       size: 24 + (idx % 3) * 6,
//       speed: 0.35 + (idx % 3) * 0.14,
//     }))
//   );

//   // Mini Snake state
//   const dirRef = useRef({ x: 1, y: 0 });
//   const [snake, setSnake] = useState([
//     { x: 4, y: 4 },
//     { x: 3, y: 4 },
//     { x: 2, y: 4 },
//   ]);
//   const [food, setFood] = useState({ x: 11, y: 4 });

//   // Target Tap state
//   const [target, setTarget] = useState({ xPct: 50, yPct: 50, keyId: 1 });

//   // Keyboard shortcut to skip once content is ready
//   useEffect(() => {
//     if (!isReady || !onSkip) return undefined;
//     const handleKeyDown = (event) => {
//       if (event.key === 'Enter' || event.key === ' ') {
//         const tag = event.target?.tagName;
//         if (tag !== 'BUTTON' && tag !== 'INPUT') {
//           event.preventDefault();
//           onSkip();
//         }
//       }
//     };
//     window.addEventListener('keydown', handleKeyDown);
//     return () => window.removeEventListener('keydown', handleKeyDown);
//   }, [isReady, onSkip]);

//   // Bubble motion loop
//   useEffect(() => {
//     if (mode !== 'bubbles') return undefined;
//     let rafId;
//     const step = () => {
//       setBubbles((prev) =>
//         prev.map((b) => {
//           const nextY = b.yPct - b.speed;
//           if (nextY < -14) {
//             return {
//               ...b,
//               xPct: 10 + Math.random() * 80,
//               yPct: 110,
//               speed: 0.32 + Math.random() * 0.35,
//             };
//           }
//           return { ...b, yPct: nextY };
//         })
//       );
//       rafId = window.requestAnimationFrame(step);
//     };
//     rafId = window.requestAnimationFrame(step);
//     return () => window.cancelAnimationFrame(rafId);
//   }, [mode]);

//   const popBubble = (id) => {
//     setScore((s) => s + 1);
//     setBubbles((prev) =>
//       prev.map((b) =>
//         b.id === id
//           ? {
//               ...b,
//               xPct: 10 + Math.random() * 80,
//               yPct: 108,
//               speed: 0.35 + Math.random() * 0.35,
//             }
//           : b
//       )
//     );
//   };

//   // Mini Snake controls & tick
//   const setDirection = useCallback((nx, ny) => {
//     const cur = dirRef.current;
//     if (cur.x + nx === 0 && cur.y + ny === 0) return;
//     dirRef.current = { x: nx, y: ny };
//   }, []);

//   useEffect(() => {
//     if (mode !== 'snake') return undefined;
//     const onKey = (e) => {
//       if (e.key === 'ArrowUp' || e.key === 'w') setDirection(0, -1);
//       else if (e.key === 'ArrowDown' || e.key === 's') setDirection(0, 1);
//       else if (e.key === 'ArrowLeft' || e.key === 'a') setDirection(-1, 0);
//       else if (e.key === 'ArrowRight' || e.key === 'd') setDirection(1, 0);
//     };
//     window.addEventListener('keydown', onKey);
//     return () => window.removeEventListener('keydown', onKey);
//   }, [mode, setDirection]);

//   useEffect(() => {
//     if (mode !== 'snake') return undefined;
//     const timer = window.setInterval(() => {
//       setSnake((prev) => {
//         const head = prev[0];
//         const nextHead = {
//           x: (head.x + dirRef.current.x + GRID_COLS) % GRID_COLS,
//           y: (head.y + dirRef.current.y + GRID_ROWS) % GRID_ROWS,
//         };
//         const ateFood = nextHead.x === food.x && nextHead.y === food.y;
//         const nextSnake = ateFood ? [nextHead, ...prev] : [nextHead, ...prev.slice(0, -1)];
//         if (ateFood) {
//           setScore((s) => s + 1);
//           setFood(randomFood(nextSnake));
//         }
//         return nextSnake;
//       });
//     }, 150);
//     return () => window.clearInterval(timer);
//   }, [mode, food]);

//   const hitTarget = () => {
//     setScore((s) => s + 1);
//     setTarget((prev) => ({
//       xPct: 14 + Math.random() * 72,
//       yPct: 18 + Math.random() * 64,
//       keyId: prev.keyId + 1,
//     }));
//   };

//   const snakeSet = new Set(snake.map((s) => `${s.x},${s.y}`));

//   return (
//     <section className="interactive-loader" aria-live="polite" aria-label="Loading mini-game">
//       <div
//         className="interactive-loader__progress-track"
//         role="progressbar"
//         aria-valuemin={0}
//         aria-valuemax={100}
//         aria-valuenow={Math.round(progress * 100)}
//         aria-label="Page load progress"
//       >
//         <div
//           className="interactive-loader__progress-fill"
//           style={{ transform: `scaleX(${progress})` }}
//         >
//           <span className="interactive-loader__strip-segment--black" />
//           <span className="interactive-loader__strip-segment--yellow" />
//           <span className="interactive-loader__strip-segment--red" />
//         </div>
//       </div>

//       <div className="interactive-loader__header">
//         <div className="interactive-loader__status-group">
//           <div className="interactive-loader__status">
//             <span
//               className={`interactive-loader__dot ${isReady ? 'interactive-loader__dot--ready' : ''}`}
//               aria-hidden="true"
//             />
//             <span>{isReady ? 'Content ready' : label}</span>
//           </div>
//           <p className="interactive-loader__break-msg">
//             Please enjoy this break while the page loads
//           </p>
//         </div>

//         <div className="interactive-loader__controls">
//           <div className="interactive-loader__switcher" role="group" aria-label="Choose mini-game">
//             {MODES.map((m) => (
//               <button
//                 key={m.id}
//                 type="button"
//                 className={`interactive-loader__mode-btn ${mode === m.id ? 'interactive-loader__mode-btn--active' : ''}`}
//                 onClick={() => setMode(m.id)}
//               >
//                 {m.label}
//               </button>
//             ))}
//           </div>

//           {onSkip && (
//             <button
//               type="button"
//               className="interactive-loader__skip-btn"
//               disabled={!isReady}
//               onClick={onSkip}
//             >
//               {isReady ? 'Skip to Page' : 'Preparing…'}
//             </button>
//           )}
//         </div>
//       </div>

//       <div className="interactive-loader__arena">
//         {mode === 'bubbles' &&
//           bubbles.map((b) => (
//             <button
//               key={b.id}
//               type="button"
//               aria-label="Pop bubble"
//               className="interactive-loader__bubble"
//               style={{
//                 left: `${b.xPct}%`,
//                 top: `${b.yPct}%`,
//                 width: `${b.size}px`,
//                 height: `${b.size}px`,
//               }}
//               onClick={() => popBubble(b.id)}
//             />
//           ))}

//         {mode === 'snake' && (
//           <div className="interactive-loader__snake-wrap">
//             <div className="interactive-loader__grid" role="img" aria-label="Mini snake grid">
//               {Array.from({ length: GRID_ROWS }, (_, y) =>
//                 Array.from({ length: GRID_COLS }, (_, x) => {
//                   const isSnake = snakeSet.has(`${x},${y}`);
//                   const isFood = food.x === x && food.y === y;
//                   return (
//                     <span
//                       key={`${x}-${y}`}
//                       className={`interactive-loader__cell ${
//                         isSnake ? 'interactive-loader__cell--snake' : ''
//                       } ${isFood ? 'interactive-loader__cell--food' : ''}`}
//                     />
//                   );
//                 })
//               )}
//             </div>

//             <div className="interactive-loader__dpad" aria-label="Snake direction pad">
//               <button
//                 type="button"
//                 aria-label="Move left"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(-1, 0)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M7 1.5L3 5l4 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//               <button
//                 type="button"
//                 aria-label="Move up"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(0, -1)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M1.5 7L5 3l3.5 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//               <button
//                 type="button"
//                 aria-label="Move down"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(0, 1)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M1.5 3L5 7l3.5-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//               <button
//                 type="button"
//                 aria-label="Move right"
//                 className="interactive-loader__dpad-btn"
//                 onClick={() => setDirection(1, 0)}
//               >
//                 <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
//                   <path d="M3 1.5L7 5l-4 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
//                 </svg>
//               </button>
//             </div>
//           </div>
//         )}

//         {mode === 'target' && (
//           <button
//             key={target.keyId}
//             type="button"
//             aria-label="Hit target"
//             className="interactive-loader__target"
//             style={{ left: `${target.xPct}%`, top: `${target.yPct}%` }}
//             onClick={hitTarget}
//           >
//             <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
//               <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
//               <circle cx="12" cy="12" r="3.5" fill="currentColor" />
//             </svg>
//           </button>
//         )}
//       </div>

//       <div className="interactive-loader__meta">
//         <span>
//           {mode === 'bubbles' && 'Click or tap rising circles to pop'}
//           {mode === 'snake' && 'Use arrow keys, WASD, or controls to steer'}
//           {mode === 'target' && 'Click or tap the target ring'}
//         </span>
//         <span className="interactive-loader__score">Score: {score}</span>
//       </div>
//     </section>
//   );
// }




import React, { useCallback, useEffect, useRef, useState } from 'react';
import './interactiveLoadingScreen.css';

const GAME_MODES = ['bubbles', 'snake', 'target'];
const pickRandomMode = () => GAME_MODES[Math.floor(Math.random() * GAME_MODES.length)];

/**
 * A short, soft two-note chime (no sound file) for the moment the content is ready. It uses the Web Audio API and
 * does nothing if the browser has no audio or has not allowed sound yet (a page opened straight from the address
 * bar has had no click or key press, so the browser keeps it silent until the visitor interacts).
 */
function playReadyChime() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const start = context.currentTime + 0.02;
    [[659.25, 0], [880, 0.14]].forEach(([frequency, offset]) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.08, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.32);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.34);
    });
    window.setTimeout(() => context.close().catch(() => {}), 900);
  } catch (error) {
    /* sound is only a nicety: ignore any audio error */
  }
}

const GRID_COLS = 22;
const GRID_ROWS = 12;

const randomFood = (snake) => {
  const occupied = new Set(snake.map((seg) => `${seg.x},${seg.y}`));
  let spot = { x: 15, y: 6 };
  for (let i = 0; i < 60; i += 1) {
    const x = Math.floor(Math.random() * GRID_COLS);
    const y = Math.floor(Math.random() * GRID_ROWS);
    if (!occupied.has(`${x},${y}`)) {
      spot = { x, y };
      break;
    }
  }
  return spot;
};

export default function InteractiveLoadingScreen({
  isReady = false,
  onSkip,
  label = 'Loading…',
}) {
  const [mode] = useState(pickRandomMode);
  const [score, setScore] = useState(0);
  const [progress, setProgress] = useState(0.15);

  // Advance progress toward 90% while loading, then finish at 100% (1) when ready
  useEffect(() => {
    if (isReady) {
      setProgress(1);
      return undefined;
    }
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 0.9) return prev;
        return Math.min(0.9, Number((prev + (0.9 - prev) * 0.22).toFixed(3)));
      });
    }, 220);
    return () => window.clearInterval(timer);
  }, [isReady]);

  // One chime per loading screen, when the content turns ready (not when the loader is already ready as it appears).
  const wasReady = useRef(isReady);
  const chimed = useRef(false);
  useEffect(() => {
    if (isReady && !wasReady.current && !chimed.current) {
      chimed.current = true;
      playReadyChime();
    }
    wasReady.current = isReady;
  }, [isReady]);

  // Bubble Pop state
  const [bubbles, setBubbles] = useState(() =>
    Array.from({ length: 6 }, (_, idx) => ({
      id: idx,
      xPct: 14 + idx * 14,
      yPct: 25 + (idx % 3) * 22,
      size: 24 + (idx % 3) * 6,
      speed: 0.1 + (idx % 3) * 0.04,
    }))
  );

  // Mini Snake state
  const dirRef = useRef({ x: 1, y: 0 });
  const [snake, setSnake] = useState([
    { x: 6, y: 6 },
    { x: 5, y: 6 },
    { x: 4, y: 6 },
  ]);
  const [food, setFood] = useState({ x: 15, y: 6 });

  // Target Tap state
  const [target, setTarget] = useState({ xPct: 50, yPct: 50, keyId: 1 });

  // Keyboard shortcut to skip once content is ready
  useEffect(() => {
    if (!isReady || !onSkip) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        const tag = event.target?.tagName;
        if (tag !== 'BUTTON' && tag !== 'INPUT') {
          event.preventDefault();
          onSkip();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isReady, onSkip]);

  // Bubble motion loop
  useEffect(() => {
    if (mode !== 'bubbles') return undefined;
    let rafId;
    const step = () => {
      setBubbles((prev) =>
        prev.map((b) => {
          const nextY = b.yPct - b.speed;
          if (nextY < -14) {
            return {
              ...b,
              xPct: 10 + Math.random() * 80,
              yPct: 110,
              speed: 0.09 + Math.random() * 0.1,
            };
          }
          return { ...b, yPct: nextY };
        })
      );
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [mode]);

  const popBubble = (id) => {
    setScore((s) => s + 1);
    setBubbles((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              xPct: 10 + Math.random() * 80,
              yPct: 108,
              speed: 0.35 + Math.random() * 0.3,
            }
          : b
      )
    );
  };

  // const popBubble = (id) => {
  //   setScore((s) => s + 1);
  //   setBubbles((prev) =>
  //     prev.map((b) =>
  //       b.id === id
  //         ? {
  //             ...b,
  //             xPct: 10 + Math.random() * 80,
  //             yPct: 108,
  //             speed: 0.35 + Math.random() * 0.35,
  //           }
  //         : b
  //     )
  //   );
  // };

  // Mini Snake controls & tick
  const setDirection = useCallback((nx, ny) => {
    const cur = dirRef.current;
    if (cur.x + nx === 0 && cur.y + ny === 0) return;
    dirRef.current = { x: nx, y: ny };
  }, []);

  useEffect(() => {
    if (mode !== 'snake') return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowUp' || e.key === 'w') setDirection(0, -1);
      else if (e.key === 'ArrowDown' || e.key === 's') setDirection(0, 1);
      else if (e.key === 'ArrowLeft' || e.key === 'a') setDirection(-1, 0);
      else if (e.key === 'ArrowRight' || e.key === 'd') setDirection(1, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, setDirection]);

  useEffect(() => {
    if (mode !== 'snake') return undefined;
    const timer = window.setInterval(() => {
      setSnake((prev) => {
        const head = prev[0];
        const nextHead = {
          x: (head.x + dirRef.current.x + GRID_COLS) % GRID_COLS,
          y: (head.y + dirRef.current.y + GRID_ROWS) % GRID_ROWS,
        };
        const ateFood = nextHead.x === food.x && nextHead.y === food.y;
        const nextSnake = ateFood ? [nextHead, ...prev] : [nextHead, ...prev.slice(0, -1)];
        if (ateFood) {
          setScore((s) => s + 1);
          setFood(randomFood(nextSnake));
        }
        return nextSnake;
      });
    }, 140);
    return () => window.clearInterval(timer);
  }, [mode, food]);

  const hitTarget = () => {
    setScore((s) => s + 1);
    setTarget((prev) => ({
      xPct: 14 + Math.random() * 72,
      yPct: 18 + Math.random() * 64,
      keyId: prev.keyId + 1,
    }));
  };

  const snakeSet = new Set(snake.map((s) => `${s.x},${s.y}`));

  return (
    <section className="interactive-loader" aria-live="polite" aria-label="Loading mini-game">
      <div
        className="interactive-loader__progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-label="Page load progress"
      >
        <div
          className="interactive-loader__progress-fill"
          style={{ transform: `scaleX(${progress})` }}
        >
          <span className="interactive-loader__strip-segment--black" />
          <span className="interactive-loader__strip-segment--yellow" />
          <span className="interactive-loader__strip-segment--red" />
        </div>
      </div>

      <div className="interactive-loader__header">
        <div className="interactive-loader__status-group">
          <div className="interactive-loader__status">
            <span
              className={`interactive-loader__dot ${isReady ? 'interactive-loader__dot--ready' : ''}`}
              aria-hidden="true"
            />
            <span>{isReady ? 'Content ready' : label}</span>
          </div>
          <p className="interactive-loader__break-msg">
            Please enjoy this break while the page loads
          </p>
        </div>

        {onSkip && (
          <div className="interactive-loader__controls">
            {/* The x of the filter panel: closes the game and shows the page once it is ready. */}
            <button
              type="button"
              className="interactive-loader__close"
              disabled={!isReady}
              onClick={onSkip}
              aria-label={isReady ? 'Close the game and show the page' : 'The page is still preparing'}
              title={isReady ? 'Close' : 'Preparing…'}
            >
              ×
            </button>
          </div>
        )}
      </div>

      <div className="interactive-loader__arena">
        {mode === 'bubbles' &&
          bubbles.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-label="Pop bubble"
              className="interactive-loader__bubble"
              style={{
                left: `${b.xPct}%`,
                top: `${b.yPct}%`,
                width: `${b.size}px`,
                height: `${b.size}px`,
              }}
              onPointerDown={() => popBubble(b.id)}
            />
          ))}

        {mode === 'snake' && (
          <div className="interactive-loader__snake-wrap">
            <div className="interactive-loader__grid" role="img" aria-label="Mini snake grid">
              {Array.from({ length: GRID_ROWS }, (_, y) =>
                Array.from({ length: GRID_COLS }, (_, x) => {
                  const isSnake = snakeSet.has(`${x},${y}`);
                  const isFood = food.x === x && food.y === y;
                  return (
                    <span
                      key={`${x}-${y}`}
                      className={`interactive-loader__cell ${
                        isSnake ? 'interactive-loader__cell--snake' : ''
                      } ${isFood ? 'interactive-loader__cell--food' : ''}`}
                    />
                  );
                })
              )}
            </div>

            <div className="interactive-loader__dpad" aria-label="Snake direction pad">
              <button
                type="button"
                aria-label="Move left"
                className="interactive-loader__dpad-btn"
                onClick={() => setDirection(-1, 0)}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M7 1.5L3 5l4 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Move up"
                className="interactive-loader__dpad-btn"
                onClick={() => setDirection(0, -1)}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M1.5 7L5 3l3.5 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Move down"
                className="interactive-loader__dpad-btn"
                onClick={() => setDirection(0, 1)}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M1.5 3L5 7l3.5-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Move right"
                className="interactive-loader__dpad-btn"
                onClick={() => setDirection(1, 0)}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M3 1.5L7 5l-4 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {mode === 'target' && (
          <button
            key={target.keyId}
            type="button"
            aria-label="Hit target"
            className="interactive-loader__target"
            style={{ left: `${target.xPct}%`, top: `${target.yPct}%` }}
            onClick={hitTarget}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="12" cy="12" r="3.5" fill="currentColor" />
            </svg>
          </button>
        )}
      </div>

      <div className="interactive-loader__meta">
        <span>
          {mode === 'bubbles' && 'Click or tap rising circles to pop'}
          {mode === 'snake' && 'Use arrow keys, WASD, or controls to steer'}
          {mode === 'target' && 'Click or tap the target ring'}
        </span>
        <span className="interactive-loader__score">Score: {score}</span>
      </div>
    </section>
  );
}