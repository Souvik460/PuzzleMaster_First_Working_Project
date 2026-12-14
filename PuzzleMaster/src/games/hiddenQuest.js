import { gameTopline } from './gameChrome.js';

const SCENES = [
  { name: 'Village House', sky: '#f6c88c', ground: '#93b879', wall: '#f2dfbd', trim: '#b56850', objects: ['key', 'apple', 'book', 'cup', 'star'] },
  { name: 'Mysterious Garden', sky: '#9ad9c0', ground: '#477c63', wall: '#6ca27a', trim: '#f0d47a', objects: ['leaf', 'key', 'shell', 'coin', 'lantern'] },
  { name: 'Colorful Kitchen', sky: '#f8d3ad', ground: '#c98267', wall: '#f4e3cb', trim: '#4b9d9a', objects: ['apple', 'cup', 'star', 'coin', 'leaf'] },
  { name: 'Old Library', sky: '#b9a2c9', ground: '#694d62', wall: '#d8c6b0', trim: '#7c493b', objects: ['book', 'key', 'lantern', 'apple', 'star'] },
  { name: 'Beach Adventure', sky: '#74cbe4', ground: '#efd08b', wall: '#f4dfaa', trim: '#318eaa', objects: ['shell', 'coin', 'leaf', 'cup', 'star'] },
  { name: 'Magical Forest', sky: '#76b7a0', ground: '#3e7557', wall: '#4b8361', trim: '#e2c565', objects: ['lantern', 'leaf', 'key', 'shell', 'apple'] },
  { name: 'Treasure Room', sky: '#645c80', ground: '#7b573e', wall: '#b68a55', trim: '#f2ce72', objects: ['coin', 'key', 'star', 'shell', 'book'] },
  { name: 'Haunted Mansion', sky: '#49536e', ground: '#363a50', wall: '#7a7184', trim: '#bd8d68', objects: ['lantern', 'book', 'key', 'apple', 'star'] }
];

const OBJECTS = {
  key: { label: 'Golden key', color: '#f7c84c' },
  apple: { label: 'Red apple', color: '#ef635e' },
  book: { label: 'Blue book', color: '#63a6e8' },
  cup: { label: 'Tea cup', color: '#f4f0e5' },
  star: { label: 'Little star', color: '#ffe275' },
  leaf: { label: 'Green leaf', color: '#77d27c' },
  coin: { label: 'Gold coin', color: '#ffd45f' },
  shell: { label: 'Pink shell', color: '#f29bbc' },
  lantern: { label: 'Old lantern', color: '#ffb65c' }
};

const POSITIONS = [
  { x: 104, y: 120 }, { x: 249, y: 185 }, { x: 416, y: 111 },
  { x: 518, y: 258 }, { x: 197, y: 325 }
];

export function createHiddenQuest(level = 1, best = 0, daily = false, now = new Date()) {
  const dayNumber = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 86400000);
  const sceneIndex = daily ? dayNumber % SCENES.length : (level - 1) % SCENES.length;
  const scene = SCENES[sceneIndex];
  return {
    level, best, daily, sceneIndex, scene, found: [], score: 0,
    timeLeft: Math.max(75, 120 - (level - 1) * 5), hints: 3,
    hintedId: null, wrong: 0, timerId: null
  };
}

function objectDrawing(id, color) {
  const style = `fill="${color}" stroke="#342e45" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;
  if (id === 'key') return `<circle cx="0" cy="0" r="13" ${style}/><circle cx="0" cy="0" r="5" fill="#6a5660"/><path d="M12 9 31 28h11v9h-9v9h-9v-9L5 25" ${style}/>`;
  if (id === 'apple') return `<path d="M0-15c-16-18-27-1-24 13 3 19 14 29 24 22 10 7 22-4 25-22 2-14-10-30-25-13Z" ${style}/><path d="M0-15c-1-12 5-18 15-19" fill="none" stroke="#4b7448" stroke-width="6"/><ellipse cx="12" cy="-29" rx="9" ry="5" transform="rotate(-25 12 -29)" fill="#75bd6f"/>`;
  if (id === 'book') return `<path d="M-25-27h20q8 0 8 8v49q-7-8-15-7h-13Zm50 0H5q-8 0-8 8v49q7-8 15-7h13Z" ${style}/><path d="M0-17v43M-17-13h10m20 0h8" fill="none" stroke="#fff4d8" stroke-width="3"/>`;
  if (id === 'cup') return `<path d="M-22-17h36v34q0 12-12 12h-12q-12 0-12-12Z" ${style}/><path d="M14-10h8q14 0 9 13-3 8-17 8M-10-29q-8-9 0-14m15 14q-8-9 0-14" fill="none" stroke="#fff5dc" stroke-width="4"/>`;
  if (id === 'star') return `<path d="m0-31 9 20 22 3-16 15 4 22L0 18l-19 11 4-22-16-15 22-3Z" ${style}/>`;
  if (id === 'leaf') return `<path d="M-26 20Q-31-23 27-27 31 22-26 20Z" ${style}/><path d="M-24 18 20-20M-7 2l-3-15M5-8l13 1" fill="none" stroke="#e2ffd0" stroke-width="3"/>`;
  if (id === 'coin') return `<circle r="27" ${style}/><circle r="18" fill="none" stroke="#fff0a8" stroke-width="3"/><path d="M5-14Q-9-19-12-7q-2 8 13 11 13 3 8 14-4 9-18 2m10-39v42" fill="none" stroke="#fff0a8" stroke-width="4"/>`;
  if (id === 'shell') return `<path d="M-28 15Q-27-17 0-29 28-17 28 15q-28 22-56 0Z" ${style}/><path d="M0-24v41m0-41-13 39m13-39 14 39m-27-35-9 29m36-29 9 29" fill="none" stroke="#fff0ed" stroke-width="3"/>`;
  return `<path d="M-20-8h40v35h-40Zm-5-7h50v8h-50Zm10-9q15-24 30 0" ${style}/><path d="M-8 3h16v16H-8Z" fill="#ffe58c" stroke="#fff3c0" stroke-width="3"/>`;
}

function sceneBackdrop(scene, index) {
  const base = `<rect width="640" height="440" fill="${scene.sky}"/>`;
  const scenes = [
    `${base}<path d="M0 292Q90 250 175 290T350 286t290 5v159H0Z" fill="${scene.ground}"/><rect x="76" y="106" width="297" height="235" rx="10" fill="${scene.wall}" stroke="${scene.trim}" stroke-width="10"/><path d="m52 117 173-91 175 91Z" fill="${scene.trim}" stroke="#624e54" stroke-width="8"/><rect x="110" y="145" width="88" height="72" rx="4" fill="#8bd0d9" stroke="#795d59" stroke-width="8"/><path d="M154 148v66m-41-32h80" stroke="#f8e6c6" stroke-width="7"/><rect x="269" y="224" width="68" height="117" rx="5" fill="#82584b" stroke="#69483f" stroke-width="7"/><circle cx="321" cy="280" r="5" fill="#f3ca69"/><path d="M0 354h640M0 381h640M0 407h640" stroke="#ffffff26" stroke-width="3"/><path d="M414 311q24-62 50 0m-48-28q26-37 52 0m-45-23q22-27 42 0" fill="none" stroke="${scene.trim}" stroke-width="8" stroke-linecap="round"/><circle cx="474" cy="252" r="20" fill="#78af73"/><circle cx="500" cy="270" r="24" fill="#83bd78"/><path d="M391 341h158" stroke="#604e54" stroke-width="7" stroke-linecap="round"/>`,
    `${base}<path d="M0 277q160-45 320 0t320 0v163H0Z" fill="${scene.ground}"/><path d="M0 166h640M0 195h640" stroke="#f1dfb763" stroke-width="8"/><path d="M20 160v143m80-143v104m80-104v114m80-114v94m80-94v114m80-114v98m80-98v121m80-121v144" stroke="#755944" stroke-width="7"/><path d="M250 290V175q70-118 140 0v116" fill="none" stroke="${scene.trim}" stroke-width="14"/><circle cx="96" cy="255" r="41" fill="#4a8f62"/><circle cx="135" cy="270" r="36" fill="#67aa68"/><circle cx="516" cy="244" r="48" fill="#4c9365"/><path d="M0 340q55-55 110 0t110 0 110 0 110 0 110 0 110 0" fill="none" stroke="#d3bf77" stroke-width="9"/><path d="M40 339v-29m0 7-14-12m14 21 15-15m98 29v-38m0 8-14-12m14 23 14-17m377 35v-34m0 6-14-13m14 21 14-14" stroke="#99d17b" stroke-width="6" stroke-linecap="round"/>`,
    `${base}<rect y="278" width="640" height="162" fill="${scene.ground}"/><path d="M0 0h640v278H0Z" fill="${scene.wall}"/><path d="M0 60h640M0 120h640M0 180h640M80 0v278m80-278v278m80-278v278m80-278v278m80-278v278m80-278v278m80-278v278" stroke="#ffffff36" stroke-width="3"/><rect x="64" y="70" width="210" height="143" rx="10" fill="${scene.trim}" stroke="#fff1d2" stroke-width="7"/><path d="M168 74v135M72 140h193" stroke="#fff0d1" stroke-width="6"/><rect x="335" y="76" width="225" height="136" rx="10" fill="#72aaa2" stroke="#fff1d2" stroke-width="7"/><path d="M348 104h196m-196 46h196" stroke="#d5efdc" stroke-width="5"/><rect x="0" y="286" width="640" height="24" fill="#b97755"/><path d="M0 310h640M0 411h640" stroke="#f2d6ae" stroke-width="8"/><rect x="465" y="211" width="74" height="75" rx="8" fill="#4a6672"/><circle cx="503" cy="246" r="25" fill="#202c39" stroke="#e5ba77" stroke-width="6"/>`,
    `${base}<rect y="0" width="640" height="440" fill="${scene.wall}"/><rect x="42" y="42" width="556" height="320" rx="12" fill="#573e48" stroke="${scene.trim}" stroke-width="10"/><path d="M55 150h530M55 246h530M55 340h530" stroke="#c28e62" stroke-width="13"/><path d="M190 48v305m192-305v305" stroke="#9c694c" stroke-width="12"/><g fill="#d88462"><rect x="72" y="75" width="25" height="65"/><rect x="105" y="93" width="27" height="47"/><rect x="144" y="67" width="29" height="73"/><rect x="216" y="89" width="28" height="52"/><rect x="260" y="68" width="30" height="74"/><rect x="315" y="91" width="27" height="49"/><rect x="408" y="70" width="29" height="72"/><rect x="452" y="87" width="30" height="54"/><rect x="515" y="69" width="32" height="73"/><rect x="75" y="170" width="30" height="73"/><rect x="121" y="185" width="30" height="58"/><rect x="220" y="172" width="29" height="71"/><rect x="267" y="181" width="28" height="62"/><rect x="310" y="170" width="30" height="73"/><rect x="407" y="177" width="31" height="66"/><rect x="455" y="169" width="28" height="74"/><rect x="513" y="182" width="31" height="61"/></g><path d="M0 375h640" stroke="${scene.ground}" stroke-width="70"/><path d="M50 367h540" stroke="#563b40" stroke-width="9"/>`,
    `${base}<path d="M0 240q160-92 320 0t320 0v200H0Z" fill="#52a9b5"/><path d="M0 274q75-20 150 0t150 0 150 0 190 0" fill="none" stroke="#c9f1e4" stroke-width="8"/><path d="M0 321q90-18 180 0t180 0 180 0 100 0v119H0Z" fill="${scene.ground}"/><circle cx="513" cy="91" r="48" fill="#ffe5a0"/><path d="M470 333q-15-119 63-204 73 70 80 204" fill="#8a6148"/><path d="M531 163q-84-54-98-91 79 4 120 62m-12-43q20-71 82-84-6 69-49 112m-30 6q48-53 117-43-42 61-107 72" fill="#43856d"/><path d="M0 365h640" stroke="#d2b778" stroke-width="5"/><path d="M98 356q20-30 39 0m-36-7q18-20 34 0" fill="none" stroke="#f8e9c2" stroke-width="4"/>`,
    `${base}<path d="M0 220Q80 125 160 220t160 0 160 0 160 0v220H0Z" fill="#376957"/><path d="M52 0v283m87-283v260m366-260v270m72-270v240" stroke="#684b3b" stroke-width="32"/><path d="M35 100q41-116 110-12M87 169q55-134 119-35m240-33q55-125 116-21m-67 88q48-105 105-18" fill="none" stroke="#83a86c" stroke-width="35" stroke-linecap="round"/><path d="M0 326q80-76 160 0t160 0 160 0 160 0v114H0Z" fill="${scene.ground}"/><path d="M20 382q80-42 160 0t160 0 160 0 140 0" fill="none" stroke="#a9c77b" stroke-width="8"/><circle cx="327" cy="91" r="5" fill="#ffef9c"/><circle cx="357" cy="144" r="6" fill="#ffe99a"/><circle cx="285" cy="184" r="4" fill="#fff5bf"/>`,
    `${base}<path d="M0 0h640v440H0Z" fill="#55475e"/><path d="M0 0 150 0 74 223 0 300Zm640 0H488l78 223 74 77Z" fill="#857066"/><path d="M0 335 190 204l85 117-98 119H0Zm640 0L450 204l-85 117 98 119h177Z" fill="#8a745d"/><path d="M162 286h316v111H162Z" fill="#98623f" stroke="#e7b65f" stroke-width="12"/><path d="M147 275h346v35H147Z" fill="#e1ae53" stroke="#ffdf88" stroke-width="6"/><path d="M319 278v117" stroke="#5d3d39" stroke-width="9"/><rect x="287" y="324" width="65" height="39" rx="7" fill="#f1cd73" stroke="#fff0ac" stroke-width="6"/><path d="M0 421h640" stroke="#c59c5e" stroke-width="30"/><circle cx="77" cy="77" r="4" fill="#ffebae"/><circle cx="554" cy="126" r="4" fill="#ffebae"/><circle cx="505" cy="54" r="3" fill="#ffebae"/>`,
    `${base}<circle cx="507" cy="87" r="47" fill="#e3d8bd"/><path d="M75 328V127l72-53 73 53v201m25 0V93l78-57 77 57v235m25 0V133l75-54 76 54v195" fill="${scene.wall}" stroke="#443f56" stroke-width="12"/><path d="M109 154h40v55h-40m100 0h-39v-55h39m79-12h43v58h-43m118 0h-43v-58h43m81 24h41v55h-41" fill="#f6d78e" stroke="#4f4759" stroke-width="8"/><path d="M274 328v-78q48-67 97 0v78" fill="#473f50" stroke="#433b4f" stroke-width="8"/><path d="M0 352h640v88H0Z" fill="${scene.ground}"/><path d="M0 376q80-26 160 0t160 0 160 0 160 0" fill="none" stroke="#a29aa2" stroke-width="6"/><path d="m115 58 8-17 8 17m256 25 8-17 8 17m130-7 8-17 8 17" stroke="#353546" stroke-width="4"/>`
  ];
  return scenes[index] || scenes[0];
}

function objectMarkup(id, index, model) {
  const position = POSITIONS[index];
  const object = OBJECTS[id];
  const found = model.found.includes(id);
  const hinted = model.hintedId === id;
  return `<g class="quest-object ${found ? 'found' : ''} ${hinted ? 'hinted' : ''}" data-quest-object="${id}" tabindex="0" role="button" aria-label="${object.label}" transform="translate(${position.x} ${position.y})">
    <circle class="quest-object-shadow" cx="3" cy="5" r="34"/>
    <g class="quest-object-art">${objectDrawing(id, object.color)}</g>
    ${found ? '<circle class="quest-found-ring" r="39"/>' : ''}
  </g>`;
}

function sceneSvg(model) {
  return `<svg id="quest-scene" viewBox="0 0 640 440" role="group" aria-label="Illustrated ${model.scene.name} scene">
    ${sceneBackdrop(model.scene, model.sceneIndex)}
    ${model.scene.objects.map((id, index) => objectMarkup(id, index, model)).join('')}
  </svg>`;
}

export function hiddenQuestMarkup(model, paused = false, soundOn = true, coins = 0) {
  const targets = model.scene.objects.map(id => {
    const object = OBJECTS[id];
    const found = model.found.includes(id);
    return `<span class="quest-target ${found ? 'target-found' : ''}" data-quest-label="${id}">${found ? '✓ ' : ''}${object.label}</span>`;
  }).join('');
  return `${gameTopline(model.level,{daily:model.daily,paused,coins,soundOn})}
    <div class="game-intro"><div class="eyebrow">HIDDEN OBJECTS · ${model.daily ? 'DAILY QUEST' : `LOCATION ${model.sceneIndex + 1} OF ${SCENES.length}`}</div><h2>Hidden Quest</h2><p>Look closely around ${model.scene.name.toLowerCase()} and find every item.</p></div>
    <div class="game-toolbar quest-toolbar"><span>Found <b id="quest-found-count">${model.found.length}/${model.scene.objects.length}</b></span><span>Score <b id="quest-score">${model.score}</b></span><span>Time <b id="quest-timer">${model.timeLeft}s</b></span><button class="text-button" id="quest-sound">${soundOn ? '♫ Sound on' : '♫ Sound off'}</button></div>
    <div class="quest-target-list" aria-label="Objects to find">${targets}</div>
    <div class="quest-scene-frame">${sceneSvg(model)}</div>
    <div class="quest-actions"><button class="secondary-button" id="quest-hint" ${model.hints ? '' : 'disabled'}>✦ Hint (${model.hints})</button><button class="secondary-button" id="quest-restart">↻ Restart scene</button><button class="secondary-button" id="quest-daily">Daily challenge</button></div>
    <p class="game-hint">Tap the pictured objects. Each mistake costs points and 8 seconds; hints reveal one item's location.</p>
    ${model.ready ? `<div class="new-game-start"><div class="eyebrow">HOW TO PLAY</div><h3>Take in the whole scene.</h3><p>Find ${model.scene.objects.length} objects before the timer runs out. Tap a correct item to collect it; wrong taps cost 25 points and 8 seconds.</p><button class="primary-button" id="new-game-play">Explore ${model.scene.name} →</button><button class="text-button" id="new-game-daily">Play today's daily scene</button></div>` : ''}`;
}

export function clearHiddenQuest(model) {
  if (model?.timerId !== null && model?.timerId !== undefined) {
    window.clearInterval(model.timerId);
    model.timerId = null;
  }
}

export function bindHiddenQuest(model, callbacks) {
  const scene = document.querySelector('#quest-scene');
  const tick = () => {
    if (model.paused || model.ready || model.countdown || model.finished) return;
    model.timeLeft--;
    const timer = document.querySelector('#quest-timer');
    if (timer) timer.textContent = `${model.timeLeft}s`;
    if (model.timeLeft <= 0) {
      clearHiddenQuest(model);
      model.finished = true;
      callbacks.playTone?.('error');
      callbacks.complete(model.score, false);
    }
  };
  const startTimer = () => {
    if (model.timerId === null) model.timerId = window.setInterval(tick, 1000);
  };
  const wrongTap = () => {
    model.wrong++;
    model.score = Math.max(0, model.score - 25);
    model.timeLeft = Math.max(0, model.timeLeft - 8);
    callbacks.playTone?.('error');
    callbacks.render();
    if (model.timeLeft <= 0) {
      clearHiddenQuest(model);
      model.finished = true;
      callbacks.complete(model.score, false);
    }
  };
  const onSceneClick = event => {
    if (model.ready || model.countdown || model.paused || model.finished) return;
    const target = event.target.closest?.('[data-quest-object]');
    if (!target) { wrongTap(); return; }
    const id = target.dataset.questObject;
    if (model.found.includes(id)) return;
    model.found.push(id);
    model.score += 100 + Math.max(0, model.timeLeft);
    model.best = Math.max(model.best, model.score);
    model.hintedId = null;
    callbacks.playTone?.('score');
    const label = document.querySelector(`[data-quest-label="${id}"]`);
    label?.classList.add('target-found');
    if (label) label.textContent = `✓ ${OBJECTS[id].label}`;
    target.classList.add('found');
    const count = document.querySelector('#quest-found-count');
    const score = document.querySelector('#quest-score');
    if (count) count.textContent = `${model.found.length}/${model.scene.objects.length}`;
    if (score) score.textContent = String(model.score);
    if (model.found.length === model.scene.objects.length) {
      clearHiddenQuest(model);
      model.finished = true;
      callbacks.playTone?.('reward');
      callbacks.complete(model.score, true);
    }
  };
  scene?.addEventListener('click', onSceneClick);
  scene?.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.closest?.('[data-quest-object]')) {
      event.preventDefault();
      event.target.closest('[data-quest-object]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });
  document.querySelector('#new-game-play')?.addEventListener('click', () => callbacks.play(startTimer));
  document.querySelector('#new-game-daily')?.addEventListener('click', callbacks.daily);
  document.querySelector('#quest-daily')?.addEventListener('click', callbacks.daily);
  document.querySelector('#quest-restart')?.addEventListener('click', callbacks.restart);
  document.querySelector('#quest-sound')?.addEventListener('click', callbacks.toggleSound);
  document.querySelector('#quest-hint')?.addEventListener('click', () => {
    if (model.ready || model.countdown || model.paused || !model.hints) return;
    const next = model.scene.objects.find(id => !model.found.includes(id));
    if (!next) return;
    model.hints--;
    model.hintedId = next;
    callbacks.playTone?.('tap');
    callbacks.render();
  });
  return () => scene?.removeEventListener('click', onSceneClick);
}
