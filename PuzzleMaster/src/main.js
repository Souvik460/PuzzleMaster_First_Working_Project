import './style.css';
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';
import { gameTopline } from './games/gameChrome.js';
import { bindHiddenQuest, clearHiddenQuest, createHiddenQuest, hiddenQuestMarkup } from './games/hiddenQuest.js';
import { createZombieProgress } from './games/zombieSquadLogic.js';

const STORAGE_KEY = 'puzzlemaster_v1';
const SESSION_KEY = 'puzzlemaster_session';
const PLAYER_GAME_IDS = Object.freeze(['sort', 'flappy', 'hiddenQuest', 'zombieSquad']);
let storageKey = STORAGE_KEY;

const freshState = () => ({
  profile: {
    name: 'Guest Player', coins: 120, bestScore: 0, joinedAt: Date.now(),
    xp: 0, streak: 0, lastActiveDate: '', lastDailyReward: '',
    coinEarnings: { date: '', amount: 0 }, lifetimeCoinsEarned: 0, missionClaims: [],
    avatar: null, avatarId: 'tiger', vipInterestPlan: null,
    gameLevels: { sort: 1, tap: 1, blocks: 1, flappy: 1, merge2048: 1, screwMaster: 1, hiddenQuest: 1, zombieSquad: 1 },
    zombieSquad: createZombieProgress(),
    dailyChallengeClaims: [], weeklyClaims: [], gameStars: {}, achievements: []
  },
  stats: { gamesPlayed: 0, levelsCompleted: 0, totalScore: 0, sessions: 0 },
  events: [],
  scores: [],
  settings: { sound: true, animations: true }
});

let state = loadState();
let currentView = 'home';
let activeGame = null;
let gameState = {};
let sortSelected = null;
let adminUnlocked = false;
let adminChecking = false;
let adminError = '';
let adminConfigured = false;
let adminSessionTimer = null;
let playerAuthUser = null;
let playerAuth = null;
let playerAuthConfigured = false;
let playerAuthReady = false;
let playerAuthMode = 'signin';
let playerAuthMessage = '';
let playerAuthError = '';
let playerAuthBusy = false;
let playerAuthCompleting = false;
let playerAuthEmail = '';
let playerAuthName = '';
let playerAuthTermsAccepted = false;
let authIntroPlayed = false;
let gameSearchQuery = '';
let gameCategory = 'all';
let vipPlanDialog = null;
let countdownTimer = null;
let completionTimer = null;
let splashTimer = null;
let flappyFrame = null;
let flappyKeyHandler = null;
let flappyPointerHandler = null;
let flappyResizeObserver = null;
let audioContext = null;
let moduleCleanup = null;
let zombieGameModule = null;
const avatarOptions = [
  { id: 'tiger', name: 'Tiger', image: '🐯' },
  { id: 'leopard', name: 'Leopard', image: '🐆' },
  { id: 'wolf', name: 'Wolf', image: '🐺' },
  { id: 'fox', name: 'Fox', image: '🦊' },
  { id: 'lion', name: 'Lion', image: '🦁' },
  { id: 'monkey', name: 'Monkey', image: '🐵' }
];

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey));
    const defaults = freshState();
    return parsed ? {
      ...defaults, ...parsed,
      stats: { ...defaults.stats, ...(parsed.stats || {}) },
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      profile: {
        ...defaults.profile, ...(parsed.profile || {}),
        coinEarnings: { ...defaults.profile.coinEarnings, ...(parsed.profile?.coinEarnings || {}) },
        gameLevels: { ...defaults.profile.gameLevels, ...(parsed.profile?.gameLevels || {}) },
        lifetimeCoinsEarned: Math.max(0, Number(parsed.profile?.lifetimeCoinsEarned) || Number(parsed.profile?.coins) || 0),
        missionClaims: Array.isArray(parsed.profile?.missionClaims) ? parsed.profile.missionClaims : [],
        dailyChallengeClaims: Array.isArray(parsed.profile?.dailyChallengeClaims) ? parsed.profile.dailyChallengeClaims : [],
        weeklyClaims: Array.isArray(parsed.profile?.weeklyClaims) ? parsed.profile.weeklyClaims : [],
        gameStars: { ...defaults.profile.gameStars, ...(parsed.profile?.gameStars || {}) },
        achievements: Array.isArray(parsed.profile?.achievements) ? parsed.profile.achievements : []
      },
      events: Array.isArray(parsed.events) ? parsed.events : [],
      scores: Array.isArray(parsed.scores) ? parsed.scores : []
    } : defaults;
  } catch { return freshState(); }
}
function saveState() { localStorage.setItem(storageKey, JSON.stringify(state)); render(); }
function logEvent(type, detail = {}) {
  state.events.unshift({ id: crypto.randomUUID?.() || String(Date.now() + Math.random()), type, at: Date.now(), detail });
  state.events = state.events.slice(0, 1500);
  localStorage.setItem(storageKey, JSON.stringify(state));
}
function fmtDate(ts) { return new Date(ts).toLocaleString(); }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function isLocalhostName(hostname) {
  const host=String(hostname||'').toLowerCase().replace(/^\[|\]$/g,'');
  return host==='localhost'||host==='::1'||/^127(?:\.\d{1,3}){3}$/.test(host);
}
function avatarMarkup(sizeClass) {
  const src=typeof state.profile.avatar==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,/.test(state.profile.avatar)?state.profile.avatar:'';
  if(src)return `<img class="${sizeClass}" src="${escapeHtml(src)}" alt="Player avatar">`;
  const choice=avatarOptions.find(option=>option.id===state.profile.avatarId)||avatarOptions[0];
  return choice?`<span class="${sizeClass} animal-avatar" role="img" aria-label="${choice.name} avatar">${choice.image}</span>`:`<span class="${sizeClass}">${escapeHtml((state.profile.name||'G').slice(0,1).toUpperCase())}</span>`;
}
function firebaseConfig() {
  const env = import.meta.env;
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID
  };
  return Object.values(config).every(value => typeof value === 'string' && value.trim() && !value.includes('YOUR_'))
    ? config
    : null;
}
function requiresPlayerSignIn() { return !isLocalhostName(window.location.hostname); }
function authPage() {
  const authHeading = playerAuthMode === 'signup' ? 'Create your player account' : 'Welcome back, player';
  const actionLabel = playerAuthMode === 'signup' ? 'Create account' : 'Sign in';
  const message = playerAuthMessage ? `<div class="auth-notice" role="status">${escapeHtml(playerAuthMessage)}</div>` : '';
  const error = playerAuthError ? `<div class="auth-error" role="alert">${escapeHtml(playerAuthError)}</div>` : '';
  const content = !playerAuthConfigured
    ? `<div class="auth-config-warning"><b>Sign-in setup is needed</b><p>This network version is locked until Firebase email/password sign-in is configured. Add the Firebase web settings to <code>.env.local</code>, then rebuild and restart the app.</p></div><button class="auth-submit" disabled>Sign-in unavailable</button>`
    : !playerAuthReady
      ? `<div class="auth-loading" role="status">Checking your sign-in…</div>`
      : `<form class="auth-form" id="player-auth-form">
          ${playerAuthMode==='signup'?`<label for="player-name">Your name</label><input id="player-name" name="displayName" type="text" autocomplete="name" maxlength="32" placeholder="How should we call you?" value="${escapeHtml(playerAuthName)}" required>`:''}
          <label for="player-email">Gmail address</label><input id="player-email" name="email" type="email" autocomplete="email" placeholder="you@gmail.com" value="${escapeHtml(playerAuthEmail)}" required>
          <div class="auth-password-label"><label for="player-password">Password</label><button class="auth-password-toggle" id="toggle-password" type="button" aria-pressed="false">Show</button></div>
          <input id="player-password" name="password" type="password" autocomplete="${playerAuthMode==='signup'?'new-password':'current-password'}" placeholder="${playerAuthMode==='signup'?'At least 8 characters':'Your password'}" minlength="8" required>
          ${playerAuthMode==='signup'?`<label for="player-confirm-password">Confirm password</label><input id="player-confirm-password" name="confirmPassword" type="password" autocomplete="new-password" placeholder="Enter your password again" minlength="8" required><div class="auth-terms"><input id="accept-terms" name="terms" type="checkbox" ${playerAuthTermsAccepted?'checked':''} required aria-label="I agree to the Terms and Conditions and Privacy Notice"><span>I agree to the</span><button type="button" data-auth-doc="terms">Terms and Conditions</button><span>and</span><button type="button" data-auth-doc="privacy">Privacy Notice</button></div>`:''}
          ${playerAuthMode==='signin'?'<label class="auth-remember"><input id="remember-me" name="remember" type="checkbox" checked><span>Remember me on this device</span></label><button class="auth-forgot" id="reset-password" type="button">Forgot password?</button>':''}
          <button class="auth-submit" type="submit" ${playerAuthBusy?'disabled':''}>${playerAuthBusy?'Please wait…':actionLabel}<span>→</span></button>
        </form>
        <div class="auth-mode-switch">${playerAuthMode==='signup'?'Already have an account?':'New to PuzzleMaster?'} <button type="button" data-auth-mode="${playerAuthMode==='signup'?'signin':'signup'}">${playerAuthMode==='signup'?'Sign in':'Create your account'}</button></div>`;
  return `<main class="auth-page ${playerAuthError?'has-auth-error':''}">
    <section class="auth-story"><button class="auth-brand" aria-label="PuzzleMaster"><span class="brand-mark">P</span><span>Puzzle<span>Master</span></span></button>
      <div class="auth-scene-copy"><span class="auth-kicker">A LITTLE PLAY GOES A LONG WAY</span><h1>Your next<br><em>little win</em><br>starts here.</h1><p>Four cheerful game worlds, one cozy corner of the internet.</p></div>
      <div class="auth-stage" aria-label="A traveler brings your PuzzleMaster sign-in">
        <span class="auth-stage-orb orb-one"></span><span class="auth-stage-orb orb-two"></span>
        <span class="auth-stage-spark spark-one">✦</span><span class="auth-stage-spark spark-two">✧</span><span class="auth-stage-spark spark-three">✦</span>
        <div class="auth-character" aria-hidden="true">
          <svg viewBox="0 0 260 360" role="presentation">
            <defs>
              <linearGradient id="pm-jacket" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f0f0ed"/><stop offset=".48" stop-color="#aeb4bb"/><stop offset="1" stop-color="#666b75"/></linearGradient>
              <linearGradient id="pm-trousers" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#33333a"/><stop offset="1" stop-color="#09090d"/></linearGradient>
              <linearGradient id="pm-skin" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd4b1"/><stop offset=".55" stop-color="#e6a789"/><stop offset="1" stop-color="#bd7666"/></linearGradient>
              <linearGradient id="pm-hair" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe48a"/><stop offset=".5" stop-color="#d89c37"/><stop offset="1" stop-color="#815026"/></linearGradient>
              <linearGradient id="pm-case" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#665041"/><stop offset=".42" stop-color="#2a211d"/><stop offset="1" stop-color="#100e0d"/></linearGradient>
              <radialGradient id="pm-suit-light" cx=".28" cy=".12" r=".9"><stop stop-color="#ffffff" stop-opacity=".22"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
              <filter id="pm-character-shadow" x="-.3" y="-.2" width="1.6" height="1.5"><feGaussianBlur stdDeviation="3"/></filter>
            </defs>
            <ellipse cx="132" cy="340" rx="69" ry="13" fill="#05060a" opacity=".46" filter="url(#pm-character-shadow)"/>
            <g class="character-leg leg-back"><path d="M104 237c-2 38-17 63-17 87 0 8 6 13 14 12l34-5 5-15-16-9 13-65Z" fill="url(#pm-trousers)"/>            <path d="m88 318-13 12c-5 5-2 13 6 14l46 1c10 0 15-12 8-18l-16-12Z" fill="#f3f1ea"/><path d="M81 333h47" stroke="#b8b2a8" stroke-width="3" stroke-linecap="round"/></g>
            <g class="character-leg leg-front"><path d="M142 238c7 34 8 57 9 81l-13 20c-4 7 0 15 9 15h49c8 0 12-10 6-16l-24-25-3-80Z" fill="url(#pm-trousers)"/><path d="m147 323-13 13c-5 6-2 15 7 16h57c9 0 13-11 6-17l-22-20Z" fill="#f8f6ef"/><path d="M143 341h53" stroke="#b8b2a8" stroke-width="3" stroke-linecap="round"/></g>
            <g class="character-torso">
            <path d="M97 137c-11 18-21 49-18 83l-9 27c-3 10 5 19 15 16l19-7 7-51 9-39Z" fill="url(#pm-skin)"/>
            <path d="M161 139c16 22 25 46 27 68l24 28c8 9 3 21-8 22l-19 2-36-34-18-47Z" fill="url(#pm-skin)"/>
            <path d="M99 130c-15 18-24 47-22 81l17 48c27 15 66 16 93-1l6-47c-2-36-15-64-31-80Z" fill="url(#pm-jacket)"/>
            <path d="M99 132c27 18 61 19 82-1l12 37c-18 15-60 18-93 2Z" fill="url(#pm-suit-light)"/>
            <path d="m105 143 28 27 23-28 15 15-24 53-19 14-18-15-23-51Z" fill="#f8f2e9"/>
            <path d="m133 170 12 10-10 45-12-38Z" fill="#d28e4b"/>
            <path d="M109 129c3 23 14 34 26 34s25-12 29-34l-3-28h-49Z" fill="url(#pm-skin)"/>
            <path d="M101 106c-7-38 9-67 38-68 30-1 48 19 43 57l-7 26-10-25-48 5-8 24Z" fill="url(#pm-hair)"/>
            <path d="M107 80c7-23 27-32 48-25 9 3 16 10 21 20-15-5-26-13-33-23-8 15-19 23-36 28Z" fill="#e2aa4e"/>
            <path d="M111 90c0-17 11-27 25-27 19 0 31 12 30 31l-2 24c-2 19-13 31-28 31-14 0-25-12-27-30Z" fill="url(#pm-skin)"/>
            <path d="M111 95c8-8 16-11 24-12 17-2 25-10 28-18 9 10 11 22 7 34l-5-9c-10 1-25-1-37-8-3 9-9 16-17 20Z" fill="url(#pm-hair)"/>
            <path d="M117 103q6-5 12 0m18 0q6-5 12 0" fill="none" stroke="#493448" stroke-width="3" stroke-linecap="round"/>
            <g class="character-pupils"><ellipse cx="125" cy="109" rx="2.2" ry="3" fill="#283047"/><ellipse cx="154" cy="109" rx="2.2" ry="3" fill="#283047"/></g>
            <path class="character-closed-eyes" d="M117 109q6 5 12 0m18 0q6 5 12 0" fill="none" stroke="#493448" stroke-width="3" stroke-linecap="round"/>
            <path d="M133 117q4 3 8 0m-11 12q9 7 19-1" class="character-mouth" fill="none" stroke="#a75462" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M111 120q6 5 14 4m34-2q-6 6-13 6" fill="none" stroke="#a46d6b" stroke-width="2"/>
            <circle cx="112" cy="120" r="3" fill="#f4c9a8"/><circle cx="165" cy="119" r="3" fill="#f4c9a8"/>
            <path d="M79 222q-8 4-10 16l-4 10q8 8 19 1l8-16Z" fill="#e8ad8c"/>
            <path d="M203 235q9-2 15 7l7 7q-2 10-13 11l-11-8Z" fill="#e8ad8c"/>
            </g>
          </svg>
          <div class="auth-mini-case" aria-hidden="true">
            <div class="case-handle"></div><div class="case-lid"><span></span></div>
            <div class="case-body"><i class="case-lock"></i><b class="case-monogram">P</b><i class="case-corner corner-left"></i><i class="case-corner corner-right"></i></div>
            <span class="case-glow"></span>
          </div>
        </div>
        <div class="auth-floor"></div>
      </div>
      <div class="auth-story-footer">A FRIENDLY LITTLE ARCADE <span>✦</span> MADE FOR YOUR BREAK</div>
    </section>
    <section class="auth-panel"><div class="auth-mobile-brand"><span class="brand-mark">P</span> PuzzleMaster</div><div class="auth-card">
      <span class="auth-card-mark">✦</span><div class="eyebrow">${playerAuthMode==='signup'?'YOUR ARCADE IS WAITING':'GOOD TO SEE YOU'}</div><h2>${authHeading}</h2><p class="auth-subtitle">${playerAuthMode==='signup'?'Create an account with your Gmail address and password, then start playing right away.':'Sign in with your Gmail address and password to pick up where you left off.'}</p>
      ${message}${error}${content}<p class="auth-privacy">Your email is used for sign-in and account recovery. We never display your password.</p>
    </div><div class="auth-panel-footer">PuzzleMaster · Play at your own pace</div></section>
    <dialog class="auth-legal-dialog" id="auth-legal-dialog" aria-label="Account notices">
      <button class="auth-legal-close" type="button" aria-label="Close notice" data-auth-doc-close>×</button>
      <section data-auth-doc-content="terms" hidden><div class="eyebrow">PUZZLEMASTER · STARTER TERMS</div><h2 id="auth-legal-terms-title">Terms and Conditions</h2><p>By creating an account, you agree to use PuzzleMaster responsibly and keep your sign-in details private.</p><h3>Accounts and progress</h3><p>Firebase Authentication handles your email and password. Game progress, scores, avatar choices and coin balances are stored in this browser and are not currently synced between devices.</p><h3>Game rewards and plans</h3><p>Coins, scores and XP are in-game points with no cash value. VIP plan cards are informational only; this version does not process payments or provide paid benefits.</p><h3>Availability</h3><p>Games and features may change as PuzzleMaster is developed. Please do not use the service to disrupt other users or attempt unauthorized access.</p><p class="auth-legal-note">These starter terms should be reviewed and replaced with legally approved terms before public launch.</p></section>
      <section data-auth-doc-content="privacy" hidden><div class="eyebrow">PUZZLEMASTER · STARTER NOTICE</div><h2 id="auth-legal-privacy-title">Privacy Notice</h2><p>Firebase Authentication processes your email address and password to create and secure your account. PuzzleMaster does not display your password.</p><h3>Information stored on this device</h3><p>Scores, game history, coins, settings and avatar images are saved in this browser's local storage. They are not currently backed up to a PuzzleMaster server and may be removed if browser data is cleared.</p><h3>Analytics and advertising</h3><p>This version does not connect to analytics or advertising services. The admin dashboard shows local browser data only, not other players' activity or revenue.</p><p class="auth-legal-note">This starter notice describes the current app behavior and should receive a privacy review before public launch.</p></section>
    </dialog>
  </main>`;
}
function renderAuth() {
  const app=document.querySelector('#app');
  app.innerHTML=authPage();
  const authPageNode=app.querySelector('.auth-page');
  if(authIntroPlayed)authPageNode?.classList.add('auth-intro-complete');
  else authIntroPlayed=true;
  authPageNode?.addEventListener('pointermove',event=>{
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const bounds=authPageNode.getBoundingClientRect();
    const x=Math.max(-4,Math.min(4,((event.clientX-bounds.left)/bounds.width-.5)*8));
    const y=Math.max(-3,Math.min(3,((event.clientY-bounds.top)/bounds.height-.5)*6));
    authPageNode.style.setProperty('--look-x',`${x}px`);
    authPageNode.style.setProperty('--look-y',`${y}px`);
  },{passive:true});
  authPageNode?.querySelector('#player-auth-form')?.addEventListener('focusin',event=>{
    authPageNode.dataset.authFocus=event.target.id||'form';
  });
  authPageNode?.querySelector('#player-auth-form')?.addEventListener('focusout',()=>{
    window.setTimeout(()=>{
      if(!authPageNode.contains(document.activeElement))delete authPageNode.dataset.authFocus;
    },0);
  });
  const passwordInput=app.querySelector('#player-password');
  const passwordToggle=app.querySelector('#toggle-password');
  app.querySelector('#player-email')?.addEventListener('input',event=>{playerAuthEmail=event.currentTarget.value;});
  app.querySelector('#player-name')?.addEventListener('input',event=>{playerAuthName=event.currentTarget.value;});
  app.querySelector('#accept-terms')?.addEventListener('change',event=>{playerAuthTermsAccepted=event.currentTarget.checked;});
  passwordInput?.addEventListener('input',()=>{
    authPageNode?.classList.toggle('is-password-typing',Boolean(passwordInput.value)&&passwordInput.type==='password');
  });
  passwordToggle?.addEventListener('click',()=>{
    if(!passwordInput)return;
    const show=passwordInput.type==='password';
    passwordInput.type=show?'text':'password';
    passwordToggle.textContent=show?'Hide':'Show';
    passwordToggle.setAttribute('aria-pressed',String(show));
    authPageNode?.classList.toggle('password-visible',show);
    authPageNode?.classList.toggle('is-password-typing',Boolean(passwordInput.value)&&!show);
    passwordInput.focus();
  });
  const legalDialog=app.querySelector('#auth-legal-dialog');
  app.querySelectorAll('[data-auth-doc]').forEach(button=>button.addEventListener('click',()=>{
    const selected=button.dataset.authDoc;
    legalDialog?.querySelectorAll('[data-auth-doc-content]').forEach(section=>{
      section.hidden=section.dataset.authDocContent!==selected;
    });
    if(legalDialog&&!legalDialog.open)legalDialog.showModal();
  }));
  app.querySelector('[data-auth-doc-close]')?.addEventListener('click',()=>legalDialog?.close());
  document.querySelector('[data-auth-mode]')?.addEventListener('click',event=>{
    playerAuthMode=event.currentTarget.dataset.authMode;playerAuthError='';playerAuthMessage='';renderAuth();
  });
  document.querySelector('#player-auth-form')?.addEventListener('submit',submitPlayerAuth);
  document.querySelector('#reset-password')?.addEventListener('click',resetPlayerPassword);
}
function friendlyAuthError(error) {
  const messages={
    'auth/email-already-in-use':'There is already an account with this Gmail address. Try signing in.',
    'auth/invalid-credential':'That email and password combination did not match.',
    'auth/invalid-email':'Enter a valid Gmail address.',
    'auth/too-many-requests':'Too many attempts. Please wait a little and try again.',
    'auth/weak-password':'Choose a stronger password with at least 8 characters.',
    'auth/network-request-failed':'We could not reach the sign-in service. Check your connection and try again.',
    'auth/user-disabled':'This account is currently disabled. Please contact support.',
    'auth/operation-not-allowed':'Email and password sign-in is not enabled in the Firebase project yet.',
    'auth/unauthorized-domain':'This website domain is not authorized in Firebase Authentication settings.'
  };
  return messages[error?.code]||'We could not complete sign-in. Please check your details and try again.';
}
function validGmailAddress(email) { return /^[^\s@]+@gmail\.com$/i.test(email); }
async function submitPlayerAuth(event) {
  event.preventDefault();
  if(!playerAuth||playerAuthBusy)return;
  const formData=new FormData(event.currentTarget);
  const email=String(formData.get('email')||'').trim().toLowerCase();
  const password=String(formData.get('password')||'');
  const displayName=String(formData.get('displayName')||'').trim();
  const confirmPassword=String(formData.get('confirmPassword')||'');
  playerAuthEmail=email;
  playerAuthName=displayName;
  playerAuthTermsAccepted=formData.get('terms')==='on';
  if(!validGmailAddress(email)){playerAuthError='Please use a valid @gmail.com address.';renderAuth();return;}
  if(password.length<8){playerAuthError='Use a password with at least 8 characters.';renderAuth();return;}
  if(playerAuthMode==='signup'&&displayName.length<2){playerAuthError='Enter a name with at least 2 characters.';renderAuth();return;}
  if(playerAuthMode==='signup'&&password!==confirmPassword){playerAuthError='Those passwords do not match.';renderAuth();return;}
  if(playerAuthMode==='signup'&&formData.get('terms')!=='on'){playerAuthError='Please accept the Terms and Conditions and Privacy Notice to continue.';renderAuth();return;}
  playerAuthBusy=true;playerAuthError='';playerAuthMessage='';renderAuth();
  playerAuthCompleting=true;
  try{
    if(playerAuthMode==='signup'){
      const credential=await createUserWithEmailAndPassword(playerAuth,email,password);
      await updateProfile(credential.user,{displayName});
      activatePlayerAccount(credential.user);
      state.profile.name=displayName;
      localStorage.setItem(storageKey,JSON.stringify(state));
      playerAuthCompleting=false;
      playerAuthEmail='';playerAuthName='';playerAuthTermsAccepted=false;
      navigate('home');
    }else{
      await setPersistence(playerAuth,formData.get('remember')==='on'?browserLocalPersistence:browserSessionPersistence);
      const credential=await signInWithEmailAndPassword(playerAuth,email,password);
      activatePlayerAccount(credential.user);
      playerAuthCompleting=false;
      playerAuthEmail='';playerAuthName='';playerAuthTermsAccepted=false;
      navigate('home');
    }
  }catch(error){playerAuthCompleting=false;playerAuthError=friendlyAuthError(error);}
  finally{playerAuthBusy=false;render();}
}
function activatePlayerAccount(user) {
  const isSameAccount=playerAuthUser?.uid===user.uid;
  playerAuthUser=user;
  playerAuthReady=true;
  const accountStorageKey=`${STORAGE_KEY}_${user.uid}`;
  if(storageKey!==accountStorageKey){
    storageKey=accountStorageKey;
    state=loadState();
  }
  const email=String(user.email||'').toLowerCase();
  if(state.profile.name==='Guest Player')state.profile.name=user.displayName||email.split('@')[0].replace(/[._-]+/g,' ').replace(/\b\w/g,char=>char.toUpperCase()).slice(0,24);
  if(!isSameAccount)trackSession();
}
async function resetPlayerPassword() {
  const email=String(document.querySelector('#player-email')?.value||'').trim().toLowerCase();
  playerAuthEmail=email;
  if(!validGmailAddress(email)){playerAuthError='Enter your @gmail.com address first.';renderAuth();return;}
  try{
    await sendPasswordResetEmail(playerAuth,email);
    playerAuthError='';playerAuthMessage=`If an account exists for ${email}, a password reset link is on its way.`;
  }catch(error){playerAuthError=friendlyAuthError(error);}
  renderAuth();
}
function startPlayerAuth() {
  const config=firebaseConfig();
  if(!config){playerAuthReady=true;playerAuthConfigured=false;renderAuth();return;}
  try{
    playerAuth=getAuth(initializeApp(config));
    playerAuthConfigured=true;
    onAuthStateChanged(playerAuth,async user=>{
      if(user){
        const email=String(user.email||'').toLowerCase();
        if(!validGmailAddress(email)){
          playerAuthUser=null;playerAuthError='Only Gmail accounts can use this arcade.';
          await signOut(playerAuth);return;
        }
        activatePlayerAccount(user);
        if(!playerAuthCompleting)render();
        return;
      }
      playerAuthUser=null;playerAuthReady=true;storageKey=STORAGE_KEY;
      renderAuth();
    },error=>{
      playerAuthUser=null;playerAuthReady=true;playerAuthError=friendlyAuthError(error);renderAuth();
    });
  }catch(error){
    playerAuthConfigured=false;playerAuthReady=true;
    playerAuthError='Firebase could not be initialized. Check the Firebase web settings and reload.';
    renderAuth();
    console.error('PuzzleMaster Firebase setup failed:',error);
  }
}
function todayStart() { const d = new Date(); d.setHours(0,0,0,0); return d.getTime(); }
function dateKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function weekStart(ts=Date.now()) {
  const date=new Date(ts);
  date.setHours(0,0,0,0);
  date.setDate(date.getDate()-((date.getDay()+6)%7));
  return date.getTime();
}
function weekKey(ts=Date.now()) { return dateKey(weekStart(ts)); }
function awardCoins(requested) {
  const today = dateKey();
  if (state.profile.coinEarnings.date !== today) state.profile.coinEarnings = { date: today, amount: 0 };
  const amount = Math.max(0, Math.min(Math.floor(requested), 120 - state.profile.coinEarnings.amount));
  state.profile.coins += amount;
  state.profile.coinEarnings.amount += amount;
  state.profile.lifetimeCoinsEarned += amount;
  return amount;
}
function playTone(kind = 'tap') {
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if (!state.settings.sound || !AudioContextClass) return;
  audioContext=audioContext||new AudioContextClass();
  if(audioContext.state==='suspended')audioContext.resume().catch(error=>console.warn('PuzzleMaster sound could not start.',error));
  const context=audioContext;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const frequencies = { tap: 440, reward: 740, error: 190, pour: 330, flap: 580, score: 920, collision: 120, start: 520, shot: 220, reload: 280, hit: 690, supply: 980, boss: 105 };
  const duration=kind==='collision'?0.32:kind==='shot'?0.075:0.14;
  oscillator.frequency.value = frequencies[kind] || frequencies.tap;
  oscillator.type = kind==='pour'||kind==='shot'?'triangle':'sine';
  gain.gain.setValueAtTime(kind==='shot'?0.025:0.055, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration);
  oscillator.onended = () => { oscillator.disconnect();gain.disconnect(); };
}

function dailyCompletedGames() {
  return state.events.filter(e => e.type === 'game_completed' && dateKey(e.at) === dateKey()).length;
}

function shell(content) {
  return `
    <div class="app-shell">
      <aside class="sidebar">
        <button class="brand" data-view="home"><span class="brand-mark">P</span><span>Puzzle<span class="brand-light">Master</span><small>PLAY • THINK • WIN</small></span></button>
        <button class="nav-item ${currentView==='home'?'active':''}" data-view="home" aria-label="Home" title="Home"><span>⌂</span><b>Home</b></button>
        <button class="nav-item ${currentView==='games'?'active':''}" data-view="games" aria-label="Mini games" title="Mini games"><span>▦</span><b>Games</b></button>
        <button class="nav-item ${currentView==='profile'?'active':''}" data-view="profile" aria-label="My progress" title="My progress"><span>◉</span><b>Progress</b></button>
        <button class="nav-item ${currentView==='admin'?'active':''}" data-view="admin" aria-label="Admin dashboard" title="Admin dashboard"><span>▤</span><b>Admin</b></button>
        <div class="sidebar-footer" title="Data saved on this device"><span class="status-dot"></span><small>Local play</small></div>
      </aside>
      <main class="main-area">
        <header class="topbar">
          <button class="portal-brand" data-view="home" aria-label="PuzzleMaster home"><span class="brand-mark">P</span><span>Puzzle<span>Master</span><small>YOUR LITTLE ARCADE</small></span></button>
          <form class="portal-search" id="game-search-form" role="search"><label class="sr-only" for="game-search">Search games</label><input id="game-search" type="search" value="${escapeHtml(gameSearchQuery)}" placeholder="Search games and challenges"><button type="submit" aria-label="Search games">⌕</button></form>
          <div class="top-actions"><button class="sound-toggle" id="sound-toggle" aria-label="${state.settings.sound?'Mute':'Enable'} sound">${state.settings.sound?'♫':'♪'}</button><div class="coin-pill"><span class="coin-gem">✦</span> <strong>${state.profile.coins}</strong><span>coins</span></div><button class="avatar" data-view="profile" aria-label="Open player profile">${avatarMarkup('avatar-image')}</button>${playerAuthUser?`<button class="secondary-button player-signout" id="player-signout">Sign out</button>`:''}</div>
        </header>
        <section class="page-content">${content}</section>
        <footer class="mobile-footer">
          <button data-view="home" class="${currentView==='home'?'selected':''}">⌂<small>Home</small></button>
          <button data-view="games" class="${currentView==='games'?'selected':''}">▦<small>Games</small></button>
          <button data-view="profile" class="${currentView==='profile'?'selected':''}">◉<small>Progress</small></button>
          <button data-view="admin" class="${currentView==='admin'?'selected':''}">▤<small>Admin</small></button>
        </footer>
      </main>
    </div>`;
}
function pageTitle() { return ({home:'Your daily brain break',games:'Choose a challenge',profile:'Your progress',admin:'Game insights'})[currentView] || 'PuzzleMaster'; }

function homePage() {
  const played = state.stats.gamesPlayed;
  const rewardClaimed = state.profile.lastDailyReward === dateKey();
  const completedToday = dailyCompletedGames();
  const missionKey = `${dateKey()}:daily-play`;
  const missionClaimed = state.profile.missionClaims.includes(missionKey);
  const weeklyKey=weekKey();
  const weeklyProgress=weeklyCompletedGames();
  const weeklyClaimed=state.profile.weeklyClaims.includes(weeklyKey);
  const level = Math.floor(state.profile.xp / 300) + 1;
  const levelProgress = Math.floor((state.profile.xp % 300) / 3);
  const greetingHour=new Date().getHours();
  const greeting=greetingHour<12?'Good morning':greetingHour<18?'Good afternoon':'Good evening';
  const lastPlayed=state.events.find(event=>event.type==='game_started'&&event.detail?.game)?.detail.game;
  const featuredGame=PLAYER_GAME_IDS.includes(lastPlayed)?lastPlayed:'sort';
  const featuredTitle=gameName(featuredGame);
  return `
    <section class="home-hero">
      <div class="home-hero-copy"><div class="eyebrow">YOUR LITTLE ARCADE · READY WHEN YOU ARE</div><h1>${greeting},<br><span>${escapeHtml(state.profile.name)}.</span></h1><p>${lastPlayed?`Fancy another round of ${escapeHtml(featuredTitle)}? Your best score is ${bestFor(featuredGame)}.`:'A few minutes, one fresh challenge, and a little win all your own.'}</p>
        <div class="home-hero-actions"><button class="primary-button hero-play-button" data-game="${featuredGame}">${lastPlayed?'Continue':'Play'} ${escapeHtml(featuredTitle)} <span>→</span></button><button class="hero-profile-button" data-view="profile">Your progress <span>↗</span></button></div>
        <div class="home-hero-footnote"><span class="hero-live-dot"></span> Progress saved on this device <span class="hero-footnote-divider">·</span> Level ${level}</div>
      </div>
      <div class="home-hero-art" aria-hidden="true"><div class="hero-art-halo"></div><div class="hero-art-grid"></div>
        <div class="hero-glass-tube"><i></i><i></i><i></i><b></b></div>
        <div class="hero-prism prism-main"><i></i><i></i><i></i></div><div class="hero-prism prism-small"><i></i><i></i></div>
        <span class="hero-art-spark spark-a">✦</span><span class="hero-art-spark spark-b">✧</span><span class="hero-art-orbit"></span>
      </div>
    </section>
    <div class="arcade-heading"><div><div class="eyebrow">A LITTLE PLAY GOES A LONG WAY</div><h2>MINI GAMES</h2><p>Hey ${escapeHtml(state.profile.name)} — got five minutes? Pick a quick challenge, find your flow, and see how far you get.</p></div><button class="sort-games-button" data-view="games">Explore all <span>⌄</span></button></div>
    <div class="section-heading featured-heading"><div><div class="eyebrow">MADE FOR YOUR BREAK</div><h3>Pick your next little win</h3></div><button class="text-button" data-view="games">Top games <span>→</span></button></div>
    <div class="game-grid game-grid-four home-game-grid">${gameCards()}</div>
    <div class="progress-banner"><div class="level-emblem"><span>LVL</span><strong>${level}</strong></div><div class="level-copy"><strong>Level ${level} <span>·</span> ${escapeHtml(state.profile.name)}</strong><small>${state.profile.xp} XP earned · ${state.profile.streak} day streak</small><div class="xp-track"><i style="width:${levelProgress}%"></i></div></div><div class="streak-chip">✦ <b>${state.profile.streak}</b><small>STREAK</small></div></div>
    <div class="daily-grid">
      <article class="daily-card reward-card"><div class="daily-symbol">✦</div><div class="daily-copy"><div class="eyebrow">DAILY LOGIN</div><h3>Your daily spark</h3><p>${rewardClaimed?'Come back tomorrow for another reward.':'A little bonus for showing up today.'}</p></div><button class="${rewardClaimed?'secondary-button':'primary-button'}" id="claim-daily" ${rewardClaimed?'disabled':''}>${rewardClaimed?'Claimed':'Claim 25 ✦'}</button></article>
      <article class="daily-card mission-card"><div class="mission-mark">✓</div><div class="daily-copy"><div class="eyebrow">DAILY MISSION</div><h3>Play one challenge</h3><p>${completedToday?`Complete · ${completedToday} game${completedToday===1?'':'s'} played today`:'Finish any game to unlock +15 coins.'}</p></div><button class="${missionClaimed?'secondary-button':'primary-button'}" id="claim-mission" ${completedToday<1||missionClaimed?'disabled':''}>${missionClaimed?'Collected':completedToday?'Collect +15':'In progress'}</button></article>
      <article class="daily-card weekly-card"><div class="mission-mark">✦</div><div class="daily-copy"><div class="eyebrow">WEEKLY CHALLENGE</div><h3>Three little wins</h3><p>${weeklyClaimed?'This week’s reward is collected.':`${Math.min(weeklyProgress,3)}/3 completed games this week.`}</p></div><button class="${weeklyClaimed?'secondary-button':'primary-button'}" id="claim-weekly" ${weeklyProgress<3||weeklyClaimed?'disabled':''}>${weeklyClaimed?'Collected':weeklyProgress>=3?'Collect +40':'In progress'}</button></article>
    </div>
    <div class="stat-strip">
      <div class="mini-stat"><span class="stat-icon purple">▦</span><div><strong>${played}</strong><small>Games played</small></div></div>
      <div class="mini-stat"><span class="stat-icon green">✓</span><div><strong>${state.stats.levelsCompleted}</strong><small>Challenges won</small></div></div>
      <div class="mini-stat"><span class="stat-icon amber">✦</span><div><strong>${state.profile.bestScore}</strong><small>Best score</small></div></div>
    </div>
    <div class="tip-card"><span class="tip-icon">✧</span><div><strong>Make yourself at home.</strong><p>Your scores and progress stay on this device, so you can pick up where you left off.</p></div></div>`;
}
function gameCards(filter=false) {
  const cards = [
    {id:'sort', title:'Color Sort', desc:'Pour, match, and watch every color find its place.', tag:'PUZZLE', category:'puzzle', color:'violet', action:'Play Color Sort', best:bestFor('sort')},
    {id:'flappy', title:'Sky Hopper', desc:'One tap, one more gate. How long can you stay airborne?', tag:'ARCADE', category:'arcade', color:'mint', action:'Play Sky Hopper', best:bestFor('flappy')},
    {id:'hiddenQuest', title:'Hidden Quest', desc:'Explore hand-drawn places and uncover their little secrets.', tag:'BRAIN', category:'brain', color:'rose', action:'Play Hidden Quest', best:bestFor('hiddenQuest')},
    {id:'zombieSquad', title:'Last Combat: Last Stand', desc:'Lead your squad through neon-lit outbreak zones, collect supplies, and stop the boss convoy.', tag:'3D ARCADE', category:'arcade', color:'zombie', action:'Enter the front', best:bestFor('zombieSquad')}
  ];
  const visible=filter?cards.filter(card=>{
    const matchesText=`${card.title} ${card.desc} ${card.tag}`.toLowerCase().includes(gameSearchQuery.toLowerCase());
    return matchesText&&(gameCategory==='all'||gameCategory===card.category);
  }):cards;
  return visible.map(c=>`<article class="game-card ${c.color}"><div class="game-art art-${c.id}" aria-hidden="true">${gameArtwork(c.id)}</div><div class="card-top"><span class="tag">${c.tag}</span><span class="best-score">BEST <b>${c.best}</b></span></div><h3>${c.title}</h3><p>${c.desc}</p><button class="primary-button" data-game="${c.id}">${c.action}<span>→</span></button></article>`).join('');
}
function bestFor(id) { return state.scores.filter(s=>s.game===id).reduce((best,s)=>Math.max(best,Number(s.bestScore??s.score)||0),0); }
function gameArtwork(id) {
  if (id === 'sort') return `<div class="glass-tube tube-a"><i></i><i></i><i></i></div><div class="glass-tube tube-b"><i></i><i></i><i></i></div><div class="glass-tube tube-c"><i></i><i></i></div><span class="art-spark">✦</span>`;
  if (id === 'flappy') return `<div class="bird-thumbnail"><i class="bird-wing"></i><i class="bird-eye"></i></div><i class="cloud cloud-a"></i><i class="cloud cloud-b"></i><div class="mini-pipe"></div>`;
  if (id === 'hiddenQuest') return `<div class="quest-thumbnail"><i>⌂</i><b>✦</b><span>◉</span><em>✿</em></div><span class="art-spark">✧</span>`;
  if (id === 'zombieSquad') return `<div class="zombie-card-scene"><span class="zombie-card-moon"></span><i class="zombie-card-soldier soldier-one"></i><i class="zombie-card-soldier soldier-two"></i><b class="zombie-card-threat"></b><span class="zombie-card-flare"></span></div>`;
  return '';
}
function gamesPage() {
  const categories=[['all','All games'],['puzzle','Puzzle games'],['arcade','Arcade games'],['brain','Brain games']];
  const cards=gameCards(true);
  return `<div class="arcade-heading games-heading"><div><div class="eyebrow">GAMES / QUICK PLAY</div><h2>Find your fun</h2><p>Short on time or in the mood for a challenge? There’s a game for that.</p></div><span class="games-count">${PLAYER_GAME_IDS.length} little worlds to explore</span></div>
    <div class="category-strip">${categories.map(([id,label])=>`<button class="category-chip ${gameCategory===id?'selected':''}" data-category="${id}">${label}</button>`).join('')}</div>
    <div class="game-grid game-grid-four large-grid">${cards||'<div class="empty-state game-empty">No games match that search. Try another word or category.</div>'}</div>
    <div class="notice"><strong>Play at your own pace</strong><span>Scores and level progress are saved on this device. Finish a round to earn coins and track your personal best.</span></div>`;
}
function profilePage() {
  const recent = state.scores.slice(0,8);
  const level = Math.floor(state.profile.xp / 300) + 1;
  const vipPlans=[
    {id:'basic',name:'Basic',price:'₹49',period:'/ month',label:'A small upgrade',features:['Planned premium avatar set','A future starter theme']},
    {id:'standard',name:'Standard',price:'₹99',period:'/ month',label:'A little more choice',features:['Planned full avatar set','Future theme collection']},
    {id:'yearly',name:'Yearly',price:'₹999',period:'/ year',label:'Best yearly value',features:['Planned full avatar set','Future theme collection','One yearly payment']}
  ];
  const selectedAvatarId=avatarOptions.some(option=>option.id===state.profile.avatarId)?state.profile.avatarId:avatarOptions[0].id;
  return `<div class="profile-grid">
    <div class="panel profile-card">${avatarMarkup('profile-avatar')}<h2>${escapeHtml(state.profile.name)}</h2><p>Level ${level} · ${state.profile.streak} day streak</p>
      <div class="avatar-actions"><label class="secondary-button" for="avatar-upload">Upload avatar</label><input id="avatar-upload" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><button class="text-button" id="avatar-remove" ${state.profile.avatar?'':'disabled'}>Remove</button></div>
      <div class="profile-xp"><div><span>PLAYER XP</span><b>${state.profile.xp} XP</b></div><div class="xp-track"><i style="width:${Math.floor((state.profile.xp%300)/3)}%"></i></div><small>${300-state.profile.xp%300} XP to level ${level+1}</small></div>
      <div class="profile-metrics"><div><strong>${state.profile.coins}</strong><small>Coins</small></div><div><strong>${state.profile.bestScore}</strong><small>Best score</small></div><div><strong>${state.stats.gamesPlayed}</strong><small>Games</small></div></div>
      <div class="profile-badges"><div class="eyebrow">FIRST VICTORIES</div>${state.profile.achievements.length?state.profile.achievements.map(id=>`<span class="profile-badge">✦ ${escapeHtml(gameName(id.split(':')[1]))}</span>`).join(''):'<small>Win a game to earn your first badge.</small>'}</div>
      <button class="secondary-button" id="rename-player">Change display name</button>
      <div class="settings-panel"><div class="eyebrow">PREFERENCES</div><button class="setting-row" id="profile-sound"><span><b>Sound effects</b><small>Short interface and game tones</small></span><i class="toggle ${state.settings.sound?'on':''}"></i></button><button class="setting-row" id="profile-motion"><span><b>Motion effects</b><small>Respect reduced-motion preference</small></span><i class="toggle ${state.settings.animations?'on':''}"></i></button></div>
    </div>
    <div class="profile-side">
      <div class="panel avatar-panel"><div class="panel-heading"><div><div class="eyebrow">YOUR IDENTITY</div><h3>Choose an avatar</h3></div><span class="subtle">Upload or pick one</span></div><div class="avatar-picker">${avatarOptions.map(option=>`<button class="avatar-choice ${!state.profile.avatar&&selectedAvatarId===option.id?'selected':''}" data-avatar="${option.id}" aria-label="Choose ${option.name} avatar" aria-pressed="${!state.profile.avatar&&selectedAvatarId===option.id}"><span>${option.image}</span><small>${option.name}</small></button>`).join('')}</div></div>
      <div class="panel vip-preview"><div class="vip-heading"><div><div class="eyebrow">VIP COLLECTION</div><h3>A little extra sparkle, when you’re ready.</h3></div><span class="vip-preview-pill">COMING SOON</span></div><p>Compare the planned avatar and theme collections. Your prices are shown for preview only; subscriptions and perks aren’t active yet.</p><div class="vip-plan-grid">${vipPlans.map(plan=>`<article class="vip-plan ${plan.id==='standard'?'featured':''} ${state.profile.vipInterestPlan===plan.id?'plan-saved':''}"><span class="vip-plan-label">${plan.label}</span><b>${plan.name}</b><strong>${plan.price}<small>${plan.period}</small></strong><ul>${plan.features.map(feature=>`<li>${feature}</li>`).join('')}</ul><button type="button" data-vip-plan="${plan.id}">${state.profile.vipInterestPlan===plan.id?'Preference saved':'View plan'}</button></article>`).join('')}</div><span class="vip-status">PREVIEW ONLY · NO CHECKOUT OR CHARGES</span></div>
      <div class="panel"><div class="panel-heading"><div><div class="eyebrow">ACTIVITY</div><h3>Recent games</h3></div><span class="subtle">Latest 8</span></div>${recent.length?`<div class="activity-list">${recent.map(s=>`<div class="activity-row"><span class="activity-badge">${gameIcon(s.game)}</span><div class="activity-info"><strong>${gameName(s.game)}</strong><small>${fmtDate(s.at)}</small></div><b>+${s.score} pts</b></div>`).join('')}</div>`:'<div class="empty-state">No games played yet. Choose a challenge to get started.</div>'}</div>
    </div>
  </div>${vipPlanDialog?vipPlanDialogMarkup(vipPlans.find(plan=>plan.id===vipPlanDialog)):''}`;
}
function vipPlanDialogMarkup(plan) {
  if(!plan)return '';
  return `<div class="result-overlay vip-dialog-overlay" role="presentation"><section class="vip-dialog" role="dialog" aria-modal="true" aria-labelledby="vip-dialog-title"><button class="vip-dialog-close" data-vip-close aria-label="Close plan details">×</button><span class="vip-dialog-icon">✦</span><div class="eyebrow">VIP PLAN PREVIEW</div><h2 id="vip-dialog-title">${plan.name}</h2><div class="vip-dialog-price">${plan.price}<small>${plan.period}</small></div><p>We’ve noted this as a plan preference on this device only. No account is charged, no subscription is created, and the planned perks are not active.</p><button class="primary-button" data-vip-save="${plan.id}">Save plan preference</button><button class="text-button" data-vip-close>Not now</button><small class="vip-dialog-footnote">Purchases will only be enabled after secure billing is configured.</small></section></div>`;
}
function gameIcon(id) { return ({sort:'◉',tap:'▦',blocks:'▧',flappy:'➤',merge2048:'▦',screwMaster:'⚙',hiddenQuest:'⌕',zombieSquad:'◈'})[id] || '✦'; }
function gameName(id) { return ({sort:'Color Sort',tap:'Tap Away',blocks:'Block Fit',flappy:'Sky Hopper',merge2048:'Merge 2048',screwMaster:'Screw Master',hiddenQuest:'Hidden Quest',zombieSquad:'Last Combat: Last Stand'})[id] || id; }
function starsForGame(id, score) {
  if(id==='hiddenQuest')return gameState.quest.wrong===0&&gameState.quest.timeLeft>=45?3:gameState.quest.wrong<=2&&gameState.quest.timeLeft>=20?2:1;
  return score>=300?3:score>=150?2:1;
}

function adminPage() {
  if (!isLocalhostName(window.location.hostname)) return `<div class="admin-gate panel"><div class="gate-icon">⌘</div><div class="eyebrow">LOCAL ACCESS ONLY</div><h2>Admin unavailable</h2><p>The admin dashboard can only be opened from localhost on the server machine.</p></div>`;
  if (adminChecking) return `<div class="admin-gate panel"><div class="gate-icon">⌘</div><h2>Checking admin session</h2><p>Verifying the local administrator session…</p></div>`;
  if (!adminConfigured) return `<div class="admin-gate panel"><div class="gate-icon">⌘</div><div class="eyebrow">ADMIN NOT CONFIGURED</div><h2>Sign-in unavailable</h2><p>Set a strong <code>PUZZLEMASTER_ADMIN_PASSWORD</code> environment variable on the local server, then restart it.</p>${adminError?`<div class="admin-error" role="alert">${escapeHtml(adminError)}</div>`:''}</div>`;
  if (!adminUnlocked) return `<div class="admin-gate panel"><div class="gate-icon">⌘</div><div class="eyebrow">SECURE LOCAL WORKSPACE</div><h2>Administrator sign in</h2><p>Access is limited to this machine. The administrator credential is checked by the local server and is never stored in the browser.</p><form class="gate-form" id="admin-login-form"><label class="sr-only" for="admin-password">Administrator password</label><input id="admin-password" type="password" autocomplete="current-password" placeholder="Administrator password" required /><button class="primary-button" type="submit">Sign in →</button></form>${adminError?`<div class="admin-error" role="alert">${escapeHtml(adminError)}</div>`:''}<small>Configure a strong <code>PUZZLEMASTER_ADMIN_PASSWORD</code> environment variable before signing in.</small></div>`;
  const events = state.events;
  const activeToday = new Set(events.filter(e=>e.at>=todayStart() && e.type==='app_open').map(e=>e.detail.session || e.id)).size;
  const completed = events.filter(e=>e.type==='game_completed').length;
  const adEvents = events.filter(e=>e.type==='ad_reward_claimed').length;
  const totalPlayers = 1; // This local prototype has one browser profile.
  const daily = Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));const count=events.filter(e=>e.type==='game_completed'&&new Date(e.at).toDateString()===d.toDateString()).length;return {label:d.toLocaleDateString(undefined,{weekday:'short'}),count};});
  const max = Math.max(1,...daily.map(d=>d.count));
  return `<div class="admin-toolbar"><div><span class="live-dot"></span><span>Local data · Updated just now</span></div><div><button class="secondary-button small-button" id="export-data">↓ Export CSV</button><button class="secondary-button small-button" id="admin-logout">Sign out</button></div></div>
    <div class="dashboard-grid">
      <div class="metric-card"><div class="metric-head">Local player profiles <span>◉</span></div><strong>${totalPlayers}</strong><small>On this browser only</small></div>
      <div class="metric-card"><div class="metric-head">Game sessions <span>↗</span></div><strong>${state.stats.sessions}</strong><small>Recorded app visits</small></div>
      <div class="metric-card"><div class="metric-head">Challenges completed <span>✓</span></div><strong>${completed}</strong><small>Across all mini games</small></div>
      <div class="metric-card"><div class="metric-head">Reward claims <span>✦</span></div><strong>${adEvents}</strong><small>Demo reward events, not ad impressions</small></div>
    </div>
    <div class="analytics-grid"><div class="panel chart-panel"><div class="panel-heading"><div><div class="eyebrow">ENGAGEMENT</div><h3>Completed challenges</h3></div><span class="subtle">Last 7 days</span></div><div class="bar-chart">${daily.map(d=>`<div class="bar-column"><div class="bar-value">${d.count}</div><div class="bar-track"><div class="bar-fill" style="height:${Math.max(4,d.count/max*100)}%"></div></div><small>${d.label}</small></div>`).join('')}</div></div>
    <div class="panel"><div class="panel-heading"><div><div class="eyebrow">GAME MIX</div><h3>Play distribution</h3></div></div><div class="mix-list">${PLAYER_GAME_IDS.map(id=>{const n=state.scores.filter(s=>s.game===id).length;const pct=state.stats.gamesPlayed?Math.round(n/state.stats.gamesPlayed*100):0;return `<div class="mix-item"><div><span>${gameIcon(id)} ${gameName(id)}</span><b>${pct}%</b></div><div class="progress-track"><div style="width:${pct}%"></div></div></div>`}).join('')}</div><div class="small-note">Legacy scores remain in local history; this chart lists the games available now.</div></div></div>
    <div class="panel events-panel"><div class="panel-heading"><div><div class="eyebrow">EVENT STREAM</div><h3>Recent activity</h3></div><button class="text-button" id="clear-events">Clear local history</button></div>${events.length?`<div class="table-wrap"><table><thead><tr><th>Event</th><th>Details</th><th>Time</th></tr></thead><tbody>${events.slice(0,12).map(e=>`<tr><td><span class="event-pill">${escapeHtml(e.type)}</span></td><td>${escapeHtml(JSON.stringify(e.detail))}</td><td>${fmtDate(e.at)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty-state">No events yet. Play a game to populate this feed.</div>'}</div>
    <div class="warning-note"><strong>Prototype limitation</strong><p>This dashboard reads only this browser's localStorage. It does not yet show other people's devices, real-time online users, Play Store downloads, or actual AdMob revenue. The next integration stage will connect Firebase and AdMob reporting securely.</p></div>`;
}

function render() {
  document.documentElement.classList.remove('game-mode');
  document.body.classList.remove('game-mode');
  if(requiresPlayerSignIn()&&(!playerAuthReady||!playerAuthUser)){renderAuth();return;}
  const content = ({home:homePage,games:gamesPage,profile:profilePage,admin:adminPage})[currentView]();
  document.querySelector('#app').innerHTML = shell(content);
  document.documentElement.classList.toggle('motion-off', !state.settings.animations);
  bindShell();
}
function navigate(view) {
  document.documentElement.classList.remove('game-mode');
  document.body.classList.remove('game-mode');
  if(document.fullscreenElement)document.exitFullscreen().catch(error=>console.warn('PuzzleMaster could not exit fullscreen.',error));
  moduleCleanup?.();moduleCleanup=null;
  clearHiddenQuest(gameState.quest);
  if (countdownTimer !== null) clearInterval(countdownTimer);
  if (completionTimer !== null) clearTimeout(completionTimer);
  if (splashTimer !== null) clearTimeout(splashTimer);
  countdownTimer=null;completionTimer=null;splashTimer=null;
  stopFlappyLoop();
  stopFlappyResizeObserver();
  if(adminSessionTimer!==null)clearInterval(adminSessionTimer);
  adminSessionTimer=null;
  currentView=view;activeGame=null;
  if(view==='admin'&&isLocalhostName(window.location.hostname)){
    adminChecking=true;adminError='';render();checkAdminSession();return;
  }
  adminUnlocked=false;render();
}
async function checkAdminSession(){
  try{
    const response=await fetch('/api/admin/session',{credentials:'same-origin',cache:'no-store'});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Unable to verify the local admin session.');
    adminConfigured=result.configured===true;
    adminUnlocked=result.authenticated===true;
    if(!adminConfigured)adminError='Administrator sign-in is disabled because no password is configured.';
    if(adminUnlocked)watchAdminSession();
  }catch(error){adminUnlocked=false;adminConfigured=false;adminError=error.message||'The local admin service is unavailable.';}
  finally{adminChecking=false;if(currentView==='admin')render();}
}
function watchAdminSession(){
  if(adminSessionTimer!==null)clearInterval(adminSessionTimer);
  adminSessionTimer=window.setInterval(async()=>{
    if(currentView!=='admin'||!adminUnlocked){clearInterval(adminSessionTimer);adminSessionTimer=null;return;}
    try{
      const response=await fetch('/api/admin/session',{credentials:'same-origin',cache:'no-store'});
      const result=await response.json();
      if(!response.ok||result.authenticated!==true)throw new Error(result.error||'Admin session expired. Sign in again.');
    }catch(error){
      clearInterval(adminSessionTimer);adminSessionTimer=null;adminUnlocked=false;
      adminError=error.message||'Admin session expired. Sign in again.';
      if(currentView==='admin')render();
    }
  },30_000);
}
async function submitAdminLogin(event){
  event.preventDefault();
  const password=document.querySelector('#admin-password')?.value;
  if(!password)return;
  const submit=document.querySelector('#admin-login-form button[type="submit"]');
  if(submit)submit.disabled=true;
  adminError='';
  try{
    const response=await fetch('/api/admin/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Administrator sign-in failed.');
    adminUnlocked=true;adminError='';
    watchAdminSession();
    if(currentView==='admin')render();
  }catch(error){
    adminUnlocked=false;adminError=error.message||'Administrator sign-in failed.';
    if(currentView==='admin')render();
  }
}
async function logoutAdmin(){
  try{
    const response=await fetch('/api/admin/logout',{method:'POST',credentials:'same-origin'});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Unable to end the admin session.');
    if(adminSessionTimer!==null)clearInterval(adminSessionTimer);
    adminSessionTimer=null;adminUnlocked=false;adminError='';render();
  }catch(error){toast(error.message||'Unable to end the admin session.');}
}
function handleAvatarUpload(file){
  if(!file)return;
  const types=['image/png','image/jpeg','image/webp','image/gif'];
  if(!types.includes(file.type)){toast('Choose a PNG, JPEG, WebP, or GIF image.');return;}
  if(file.size>512*1024){toast('Avatar images must be 512 KB or smaller.');return;}
  const reader=new FileReader();
  reader.onerror=()=>toast('Could not read that image. Choose another file.');
  reader.onload=()=>{
    const avatar=String(reader.result||'');
    if(!/^data:image\/(?:png|jpeg|webp|gif);base64,/.test(avatar)){toast('That image format could not be saved.');return;}
    const previous=state.profile.avatar;
    state.profile.avatar=avatar;
    state.profile.avatarId=null;
    try{localStorage.setItem(storageKey,JSON.stringify(state));}
    catch(error){state.profile.avatar=previous;toast('There is not enough browser storage for this image.');return;}
    render();toast('Profile picture updated.');
  };
  reader.readAsDataURL(file);
}
function bindShell() {
  document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.view)));
  document.querySelectorAll('[data-game]').forEach(b=>b.addEventListener('click',()=>startGame(b.dataset.game)));
  document.querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>{gameCategory=button.dataset.category;render();}));
  document.querySelector('#game-search-form')?.addEventListener('submit',event=>{
    event.preventDefault();
    gameSearchQuery=String(document.querySelector('#game-search')?.value||'').trim();
    gameCategory='all';
    navigate('games');
  });
  document.querySelector('#player-signout')?.addEventListener('click',logoutPlayer);
  document.querySelector('#sound-toggle')?.addEventListener('click',()=>{state.settings.sound=!state.settings.sound;saveState();if(state.settings.sound)playTone();});
  document.querySelector('#claim-daily')?.addEventListener('click',claimDailyReward);
  document.querySelector('#claim-mission')?.addEventListener('click',claimDailyMission);
  document.querySelector('#claim-weekly')?.addEventListener('click',claimWeeklyReward);
  document.querySelector('#profile-sound')?.addEventListener('click',()=>{state.settings.sound=!state.settings.sound;saveState();});
  document.querySelector('#profile-motion')?.addEventListener('click',()=>{state.settings.animations=!state.settings.animations;saveState();});
  document.querySelector('#avatar-upload')?.addEventListener('change',event=>handleAvatarUpload(event.target.files?.[0]));
  document.querySelector('#avatar-remove')?.addEventListener('click',()=>{state.profile.avatar=null;saveState();toast('Profile picture removed.');});
  document.querySelectorAll('[data-avatar]').forEach(button=>button.addEventListener('click',()=>{
    const option=avatarOptions.find(item=>item.id===button.dataset.avatar);
    if(!option)return;
    state.profile.avatar=null;state.profile.avatarId=option.id;saveState();toast(`${option.name} avatar selected.`);
  }));
  document.querySelectorAll('[data-vip-plan]').forEach(button=>button.addEventListener('click',()=>{
    vipPlanDialog=button.dataset.vipPlan;render();
  }));
  document.querySelectorAll('[data-vip-close]').forEach(button=>button.addEventListener('click',()=>{vipPlanDialog=null;render();}));
  document.querySelector('[data-vip-save]')?.addEventListener('click',event=>{
    const planId=event.currentTarget.dataset.vipSave;
    if(!['basic','standard','yearly'].includes(planId))return;
    state.profile.vipInterestPlan=planId;
    logEvent('vip_plan_interest_saved',{plan:planId});
    vipPlanDialog=null;saveState();toast('Plan preference saved on this device. No payment was made.');
  });
  document.querySelector('#rename-player')?.addEventListener('click',()=>{const n=prompt('Choose a display name:',state.profile.name);if(n?.trim()){state.profile.name=n.trim().slice(0,24);saveState();}});
  document.querySelector('#admin-login-form')?.addEventListener('submit',submitAdminLogin);
  document.querySelector('#admin-logout')?.addEventListener('click',logoutAdmin);
  document.querySelector('#export-data')?.addEventListener('click',exportCSV);
  document.querySelector('#clear-events')?.addEventListener('click',()=>{if(confirm('Clear the local event history? Your scores and coins will remain.')){state.events=[];localStorage.setItem(storageKey,JSON.stringify(state));render();}});
}
async function logoutPlayer() {
  if(!playerAuth)return;
  try{
    await signOut(playerAuth);
    playerAuthUser=null;playerAuthReady=true;storageKey=STORAGE_KEY;
    playerAuthMessage='You are signed out. See you again soon!';
    renderAuth();
  }catch(error){toast(friendlyAuthError(error));}
}
function claimDailyReward() {
  if (state.profile.lastDailyReward === dateKey()) return;
  const earned = awardCoins(25);
  if (!earned) { toast('Daily coin limit reached. Play again tomorrow!'); return; }
  state.profile.lastDailyReward = dateKey();
  logEvent('daily_reward_claimed',{coins:earned});
  playTone('reward');
  saveState();
  toast(`Daily reward collected: +${earned} coins`);
}
function claimDailyMission() {
  const key = `${dateKey()}:daily-play`;
  if (!dailyCompletedGames() || state.profile.missionClaims.includes(key)) return;
  const earned = awardCoins(15);
  if (!earned) { toast('Daily coin limit reached. Play again tomorrow!'); return; }
  state.profile.missionClaims.push(key);
  state.profile.missionClaims = state.profile.missionClaims.slice(-30);
  logEvent('daily_mission_claimed',{mission:'daily-play',coins:earned});
  playTone('reward');
  saveState();
  toast(`Mission complete: +${earned} coins`);
}
function weeklyCompletedGames() {
  const start=weekStart();
  return state.events.filter(event=>event.type==='game_completed'&&event.at>=start&&event.detail?.daily!==true).length;
}
function claimWeeklyReward() {
  const key=weekKey();
  state.profile.weeklyClaims=Array.isArray(state.profile.weeklyClaims)?state.profile.weeklyClaims:[];
  if(weeklyCompletedGames()<3||state.profile.weeklyClaims.includes(key))return;
  const earned=awardCoins(40);
  if(!earned){toast('Daily coin limit reached. Try collecting this weekly reward tomorrow.');return;}
  state.profile.weeklyClaims.push(key);
  state.profile.weeklyClaims=state.profile.weeklyClaims.slice(-24);
  logEvent('weekly_challenge_claimed',{challenge:'three-wins',coins:earned});
  playTone('reward');
  saveState();
  toast(`Weekly challenge complete: +${earned} coins`);
}
function exportCSV() {
  const rows=[['event','timestamp','details'],...state.events.map(e=>[e.type,new Date(e.at).toISOString(),JSON.stringify(e.detail)])];
  const csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='puzzlemaster-events.csv';a.click();URL.revokeObjectURL(a.href);
}
function startGame(id, {daily=false}={}) {
  if(!PLAYER_GAME_IDS.includes(id)){toast('That game is not available.');return;}
  moduleCleanup?.();moduleCleanup=null;
  clearHiddenQuest(gameState.quest);
  if (countdownTimer !== null) clearInterval(countdownTimer);
  if (completionTimer !== null) clearTimeout(completionTimer);
  if (splashTimer !== null) clearTimeout(splashTimer);
  countdownTimer=null;completionTimer=null;splashTimer=null;
  stopFlappyLoop();
  stopFlappyResizeObserver();
  const level=Math.max(1,Number(state.profile.gameLevels[id])||1);
  activeGame=id; gameState={started:Date.now(),moves:0,score:0,selected:null,board:[],paused:false,countdown:['hiddenQuest','zombieSquad'].includes(id)?0:3,level,daily,finished:false};
  sortSelected=null;
  logEvent('game_started',{game:id,daily});
  if(id==='sort') initSort();
  if(id==='flappy') initFlappy();
  if(id==='hiddenQuest'){gameState.quest=createHiddenQuest(level,bestFor(id),daily);gameState.quest.ready=true;}
  if(id==='zombieSquad')state.profile.zombieSquad=createZombieProgress(state.profile.zombieSquad);
  renderGame();
  if(id==='zombieSquad'&&!zombieGameModule){
    const loadingGameStarted=gameState.started;
    import('./games/zombieSquad.js').then(module=>{
      if(activeGame!=='zombieSquad'||gameState.started!==loadingGameStarted)return;
      zombieGameModule=module;
      renderGame();
    }).catch(error=>{
      console.error('Last Combat failed to load.',error);
      if(activeGame!=='zombieSquad'||gameState.started!==loadingGameStarted)return;
      activeGame=null;
      navigate('games');
      toast('Last Combat could not load. Check your connection and try again.');
    });
    return;
  }
  if(gameState.countdown>0)countdownTimer=window.setInterval(()=>{
    if(!activeGame){clearInterval(countdownTimer);countdownTimer=null;return;}
    gameState.countdown--;
    if(gameState.countdown<=0){clearInterval(countdownTimer);countdownTimer=null;gameState.countdown=0;}
    renderGame();
  },700);
}
function beginNewGame(onStarted) {
  const onRoundStarted=typeof onStarted==='function'?onStarted:null;
  gameState.ready=false;
  gameState.countdown=3;
  if(gameState.quest){gameState.quest.ready=false;gameState.quest.countdown=true;}
  if(countdownTimer!==null)clearInterval(countdownTimer);
  renderGame();
  countdownTimer=window.setInterval(()=>{
    gameState.countdown--;
    if(gameState.countdown<=0){
      clearInterval(countdownTimer);countdownTimer=null;gameState.countdown=0;
      if(gameState.quest)gameState.quest.countdown=false;
      onRoundStarted?.();
    }
    renderGame();
  },700);
}
function gameHeader(title,sub) { return `${gameTopline(gameState.level,{daily:gameState.daily,paused:gameState.paused,coins:state.profile.coins,soundOn:state.settings.sound})}<div class="game-intro"><div class="eyebrow">PUZZLE CHALLENGE · LEVEL ${gameState.level||1}</div><h2>${title}</h2><p>${sub}</p></div>`; }
function renderGame() {
  moduleCleanup?.();moduleCleanup=null;
  stopFlappyLoop();
  stopFlappyResizeObserver();
  document.documentElement.classList.add('game-mode');
  document.body.classList.add('game-mode');
  let body='';
  if(activeGame==='sort') body=sortGame();
  if(activeGame==='flappy') body=flappyGame();
  if(activeGame==='hiddenQuest') body=hiddenQuestMarkup(gameState.quest,gameState.paused,state.settings.sound,state.profile.coins);
  if(activeGame==='zombieSquad') body=zombieGameModule
    ? zombieGameModule.zombieSquadMarkup({level:gameState.level,coins:state.profile.coins,soundOn:state.settings.sound,progress:state.profile.zombieSquad,best:bestFor(activeGame)})
    : `<div class="zombie-loading"><div class="zombie-loading-card" role="status"><span class="eyebrow">PREPARING YOUR OPERATION</span><h2>Loading Last Combat…</h2><p>The 3D battlefield is being prepared.</p><button class="text-button" data-view="games">Back to games</button></div></div>`;
  if(gameState.paused) body+=`<div class="pause-overlay"><div class="pause-card"><span class="eyebrow">TAKE YOUR TIME</span><h2>Game paused</h2><p>Your progress is right where you left it.</p><button class="primary-button" id="resume-game">Resume game</button><button class="secondary-button" id="restart-game">Restart round</button><button class="text-button" id="pause-exit-game">Exit to games</button></div></div>`;
  if(gameState.countdown>0) body+=`<div class="countdown-overlay" aria-live="polite"><span>GET READY</span><strong>${gameState.countdown}</strong></div>`;
  const stageClass=activeGame==='flappy'?' flappy-stage':activeGame==='zombieSquad'?' zombie-stage':'';
  document.querySelector('#app').innerHTML=shell(`<div class="game-stage${stageClass}">${body}</div>`);
  document.documentElement.classList.toggle('motion-off', !state.settings.animations);
  bindShell();
  document.querySelector('#back-games')?.addEventListener('click',()=>{activeGame=null;navigate('games');});
  if(activeGame!=='zombieSquad')document.querySelector('#game-pause')?.addEventListener('click',()=>{gameState.paused=!gameState.paused;if(gameState.quest)gameState.quest.paused=gameState.paused;renderGame();});
  document.querySelector('#resume-game')?.addEventListener('click',()=>{gameState.paused=false;if(gameState.quest)gameState.quest.paused=false;renderGame();});
  document.querySelector('#restart-game')?.addEventListener('click',()=>startGame(activeGame,{daily:gameState.daily}));
  document.querySelector('#pause-exit-game')?.addEventListener('click',()=>navigate('games'));
  document.querySelector('#game-hud-restart')?.addEventListener('click',()=>startGame(activeGame,{daily:gameState.daily}));
  if(activeGame!=='zombieSquad')document.querySelector('#game-hud-sound')?.addEventListener('click',()=>{
    state.settings.sound=!state.settings.sound;
    localStorage.setItem(storageKey,JSON.stringify(state));
    if(state.settings.sound)playTone();
    renderGame();
  });
  document.querySelector('#game-fullscreen')?.addEventListener('click',toggleGameFullscreen);
  updateFullscreenButton();
  bindGame();
  if(activeGame==='zombieSquad'&&zombieGameModule){
    const soundButton=document.querySelector('#game-hud-sound');
    moduleCleanup=zombieGameModule.mountZombieSquad({
      canvas:document.querySelector('#zombie-canvas'),
      level:gameState.level,
      progress:state.profile.zombieSquad,
      soundOn:state.settings.sound,
      motionOn:state.settings.animations,
      onProgress:progress=>{
        state.profile.zombieSquad=progress;
        localStorage.setItem(storageKey,JSON.stringify(state));
      },
      onScore:score=>{gameState.score=score;},
      onComplete:score=>finishGame(score,true),
      onDefeat:score=>finishGame(score,false),
      playTone,
      toast,
      onSoundChange:enabled=>{
        state.settings.sound=enabled;
        localStorage.setItem(storageKey,JSON.stringify(state));
        if(soundButton){
          soundButton.textContent=enabled?'♫':'♪';
          soundButton.setAttribute('aria-label',enabled?'Mute sound':'Enable sound');
          soundButton.title=enabled?'Mute sound':'Enable sound';
        }
        if(enabled)playTone();
      }
    });
  }
  if(activeGame==='flappy'){
    observeFlappyViewport();
    drawFlappy();
    if(gameState.flappy.status==='running'&&!gameState.paused&&!gameState.finished)startFlappyLoop();
  }
}
async function toggleGameFullscreen() {
  const gameShell=document.querySelector('.app-shell');
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(gameShell?.requestFullscreen)await gameShell.requestFullscreen({navigationUI:'hide'});
    else toast('Fullscreen is not supported by this browser. The game will stay in immersive mode.');
  }catch(error){
    toast('Fullscreen could not start. You can keep playing in immersive mode.');
    console.warn('PuzzleMaster fullscreen request failed.',error);
  }
}
function updateFullscreenButton() {
  const button=document.querySelector('#game-fullscreen');
  if(!button)return;
  const active=Boolean(document.fullscreenElement);
  button.setAttribute('aria-label',active?'Exit fullscreen':'Enter fullscreen');
  button.title=active?'Exit fullscreen':'Fullscreen';
  button.textContent=active?'×':'⛶';
}
function initSort() {
  const palette=['coral','teal','blue','gold','violet','lime','pink'];
  const colorCount=Math.min(palette.length,4+Math.floor((gameState.level-1)/2));
  const colors=palette.slice(0,colorCount);
  const tubes=[
    [colors[1],colors[1],colors[1],colors[0]],
    [colors[0],colors[0],colors[0]],
    [colors[1],colors[2],colors[2],colors[2]],
    Array(4).fill(colors[3]),
    [colors[2]],
    []
  ];
  for(let i=4;i<colorCount;i++)tubes.push(Array(4).fill(colors[i]));
  gameState.colorCount=colorCount;
  gameState.tubes=tubes;
  gameState.moves=0;
}
function sortGame() {
  const tubes=gameState.tubes||[];
  return `${gameHeader('Color Sort','Pour matching layers together. A whole matching run moves in one pour.')}
    <div class="game-toolbar"><span>Moves <b>${gameState.moves}</b></span><span>Colors <b>${gameState.colorCount}</b></span><button class="text-button" id="sort-reset">↻ Restart</button></div>
    <div class="tube-board">${tubes.map((tube,i)=>`<button class="tube ${sortSelected===i?'chosen':''}" data-tube="${i}" aria-label="Tube ${i+1}"><span class="tube-inner">${tube.map(c=>`<i class="liquid ${c}"></i>`).join('')}</span>${gameState.splashTube===i?'<span class="liquid-splash"><i></i><i></i><i></i><i></i></span>':''}</button>`).join('')}</div>
    <div class="game-hint">Pour only onto an empty tube or a matching top color. Each pour moves as many matching layers as fit.</div>
    <div class="game-actions"><button class="primary-button" id="sort-check">Check solution</button></div>`;
}
function initFlappy(){
  gameState.flappy={status:'ready',score:0,best:bestFor('flappy'),targetScore:gameState.level*5,elapsed:0,last:0,bird:{x:220,y:280,vy:0,radius:23},pipes:[],viewport:null};
}
function flappyGame(){
  const flight=gameState.flappy;
  return `${gameTopline(gameState.level,{daily:gameState.daily,paused:gameState.paused,coins:state.profile.coins,soundOn:state.settings.sound})}
    <div class="flappy-frame"><canvas id="flappy-canvas" width="960" height="600" aria-label="Sky Hopper game area"></canvas>
      <div class="flappy-overlay-head"><div class="flappy-game-title"><span class="eyebrow">PUZZLEMASTER ARCADE</span><strong>SKY HOPPER</strong></div><div class="flappy-scoreboard"><span>GATES <b id="flappy-score">${flight.score}</b></span><span>TARGET <b>${flight.targetScore}</b></span><span>BEST <b>${flight.best}</b></span></div></div>
      ${flight.status==='ready'?'<div class="flappy-ready"><span class="eyebrow">READY FOR TAKEOFF?</span><h3>One tap. Keep soaring.</h3><button class="primary-button" id="flappy-start">Start flight →</button><small>Fly through the gates. Tap, click, or press Space to flap.</small></div>':''}
      <div class="flappy-touch-hint">TAP / CLICK · SPACE TO FLAP</div>
    </div>`;
}
function flappyScale(height){return Math.max(.65,Math.min(1.7,height/600));}
function syncFlappyViewport(flight,width,height){
  const scale=flappyScale(height);
  const previous=flight.viewport;
  if(!previous){
    flight.bird.x=width*.22;
    flight.bird.y=height*.46;
    flight.bird.radius=23*scale;
    flight.viewport={width,height,scale};
    return;
  }
  if(Math.abs(previous.width-width)<.5&&Math.abs(previous.height-height)<.5)return;
  const scaleRatio=scale/previous.scale;
  flight.bird.x*=width/previous.width;
  flight.bird.y*=height/previous.height;
  flight.bird.vy*=scaleRatio;
  flight.bird.radius=23*scale;
  for(const pipe of flight.pipes){
    pipe.x*=width/previous.width;
    pipe.gapY*=height/previous.height;
    pipe.gap*=scaleRatio;
  }
  flight.viewport={width,height,scale};
}
function observeFlappyViewport(){
  const frame=document.querySelector('.flappy-frame');
  if(!frame)return;
  if(typeof ResizeObserver==='function'){
    flappyResizeObserver=new ResizeObserver(()=>drawFlappy());
    flappyResizeObserver.observe(frame);
  }
}
function stopFlappyResizeObserver(){
  flappyResizeObserver?.disconnect();
  flappyResizeObserver=null;
}
function drawFlappy(){
  const canvas=document.querySelector('#flappy-canvas');
  const flight=gameState.flappy;
  if(!canvas||!flight)return;
  const ctx=canvas.getContext('2d');
  if(!ctx){toast('Canvas is unavailable on this device.');return;}
  const bounds=canvas.getBoundingClientRect();
  const width=Math.max(1,bounds.width||960);
  const height=Math.max(1,bounds.height||600);
  syncFlappyViewport(flight,width,height);
  const scale=flight.viewport.scale;
  const pixelRatio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(4000000/(width*height)));
  const pixelWidth=Math.round(width*pixelRatio);
  const pixelHeight=Math.round(height*pixelRatio);
  if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){
    canvas.width=pixelWidth;
    canvas.height=pixelHeight;
  }
  ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
  const themes=[
    {name:'CLOUD REEF',sky:['#43b9e8','#b4f1eb','#ffe0a2'],hills:'#78bf9b',ground:'#548e69',pipe:['#1c766e','#79efb9','#36aa85'],bird:['#ffd978','#ffb54d','#df694f']},
    {name:'SUNSET COVE',sky:['#603d8e','#ec8d9f','#ffd18a'],hills:'#715a92',ground:'#a96a5e',pipe:['#6d508f','#dda4ee','#8c68ad'],bird:['#fff0ab','#ff9b72','#df5f66']},
    {name:'MOONLIT PEAKS',sky:['#111d49','#4c5a91','#d69bc3'],hills:'#465380',ground:'#48536d',pipe:['#2d6d81','#79d4e0','#428a9d'],bird:['#d9f6ff','#80d8e8','#447db4']},
    {name:'JADE GARDEN',sky:['#075e68','#48b894','#d5edaa'],hills:'#43856c',ground:'#387c5b',pipe:['#247b55','#8ce581','#4dbb70'],bird:['#fff0a7','#f2ca59','#dc7545']}
  ];
  const themeIndex=Math.floor(Math.max(state.profile.lifetimeCoinsEarned,state.profile.coins)/20)+Math.floor(flight.score/5);
  const theme=themes[themeIndex%themes.length];
  const gradient=ctx.createLinearGradient(0,0,0,height);
  gradient.addColorStop(0,theme.sky[0]);
  gradient.addColorStop(.72,theme.sky[1]);
  gradient.addColorStop(1,theme.sky[2]);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
  ctx.save();
  ctx.globalAlpha=.42;
  const cloudSpan=width+140*scale;
  for(let i=0;i<6;i++){
    const cloudStep=width/5;
    const x=((i*cloudStep-flight.elapsed*32*scale+cloudSpan*2)%cloudSpan)-75*scale;
    const y=height*(.13+(i%3)*.14);
    ctx.fillStyle='#ffffff';
    ctx.beginPath();ctx.ellipse(x,y,45*scale,13*scale,0,0,Math.PI*2);ctx.ellipse(x+25*scale,y-8*scale,25*scale,18*scale,0,0,Math.PI*2);ctx.ellipse(x+48*scale,y,34*scale,11*scale,0,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  if(themeIndex%themes.length===2){
    ctx.save();ctx.globalAlpha=.7;ctx.fillStyle='#f4f4ff';
    for(let i=0;i<38;i++){const x=(i*173*scale)%width,y=(i*97*scale)%(height*.56);ctx.globalAlpha=.35+((i%3)*.2);ctx.beginPath();ctx.arc(x,y,(1+(i%2))*scale,0,Math.PI*2);ctx.fill();}
    ctx.restore();
  }
  ctx.fillStyle=theme.hills;
  ctx.beginPath();ctx.moveTo(0,height*.72);for(let x=0;x<=width;x+=80*scale)ctx.lineTo(x,height*.66+Math.sin(x*.012/scale)*28*scale);ctx.lineTo(width,height);ctx.lineTo(0,height);ctx.fill();
  for(const pipe of flight.pipes)drawFlappyPipe(ctx,pipe,height,theme,scale);
  const bird=flight.bird;
  ctx.save();
  ctx.translate(bird.x,bird.y);
  ctx.rotate(Math.max(-.35,Math.min(.75,bird.vy/(700*scale))));
  ctx.scale(scale,scale);
  ctx.shadowColor='#25283b66';ctx.shadowBlur=15;ctx.shadowOffsetY=7;
  const wing=ctx.createLinearGradient(-18,-5,9,16);
  wing.addColorStop(0,theme.bird[0]);wing.addColorStop(1,theme.bird[2]);
  ctx.fillStyle=wing;ctx.beginPath();ctx.ellipse(-10,7,17,9,Math.sin(flight.elapsed*18)*.32,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#ffffff7a';ctx.lineWidth=1.3;
  for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-20+i*5,7+i*2);ctx.quadraticCurveTo(-8+i*3,2+i*3,2+i*3,9+i*2);ctx.stroke();}
  const body=ctx.createRadialGradient(-9,-12,2,0,0,32);
  body.addColorStop(0,theme.bird[0]);body.addColorStop(.57,theme.bird[1]);body.addColorStop(1,theme.bird[2]);
  ctx.fillStyle=body;ctx.beginPath();ctx.ellipse(0,0,28,22,0,0,Math.PI*2);ctx.fill();
  ctx.shadowColor='transparent';
  const belly=ctx.createRadialGradient(3,3,1,1,6,18);
  belly.addColorStop(0,'#fff3c4dd');belly.addColorStop(1,'#fff3c400');
  ctx.fillStyle=belly;ctx.beginPath();ctx.ellipse(3,5,16,12,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(11,-9,8,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#25243b';ctx.beginPath();ctx.arc(13,-9,3,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(14,-10,1,0,Math.PI*2);ctx.fill();
  const beak=ctx.createLinearGradient(23,-2,40,9);
  beak.addColorStop(0,'#ffd57b');beak.addColorStop(1,'#f06a4f');
  ctx.fillStyle=beak;ctx.beginPath();ctx.moveTo(23,-2);ctx.lineTo(42,4);ctx.lineTo(24,10);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#fff6d477';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-18,-13);ctx.quadraticCurveTo(-4,-24,8,-17);ctx.stroke();
  ctx.restore();
  ctx.fillStyle='#17213b88';ctx.font=`800 ${Math.max(32,44*scale)}px Manrope, sans-serif`;ctx.textAlign='center';ctx.fillText(String(flight.score),width/2+2*scale,height*.15+2*scale);
  ctx.fillStyle='#ffffff';ctx.fillText(String(flight.score),width/2,height*.15);
  ctx.fillStyle='#ffffffdd';ctx.font=`700 ${Math.max(10,12*scale)}px sans-serif`;ctx.fillText(theme.name,width/2,height*.15+24*scale);
  const floorHeight=42*scale,floorY=height-floorHeight;ctx.fillStyle=theme.ground;ctx.fillRect(0,floorY,width,8*scale);ctx.fillStyle=theme.sky[2];ctx.fillRect(0,floorY+8*scale,width,height-floorY);
  for(let x=0;x<width;x+=44*scale){ctx.fillStyle='#ffffff25';ctx.fillRect((x-flight.elapsed*80*scale)%width,floorY+12*scale,22*scale,4*scale);}
}
document.addEventListener('fullscreenchange',()=>{
  updateFullscreenButton();
  if(activeGame==='flappy')drawFlappy();
});
window.addEventListener('resize',()=>{
  if(activeGame==='flappy')drawFlappy();
},{passive:true});
function drawFlappyPipe(ctx,pipe,height,theme,scale){
  const width=74*scale,capWidth=8*scale,capHeight=24*scale,gap=pipe.gap,topEnd=pipe.gapY-gap/2,bottomStart=pipe.gapY+gap/2;
  const drawPart=(y,h,flip)=>{
    const gradient=ctx.createLinearGradient(pipe.x,0,pipe.x+width,0);
    gradient.addColorStop(0,theme.pipe[0]);gradient.addColorStop(.35,theme.pipe[1]);gradient.addColorStop(.72,theme.pipe[2]);gradient.addColorStop(1,theme.pipe[0]);
    ctx.fillStyle=gradient;ctx.fillRect(pipe.x,y,width,h);
    ctx.strokeStyle='#c1ffe766';ctx.lineWidth=3*scale;ctx.strokeRect(pipe.x+2*scale,y+2*scale,width-4*scale,h-4*scale);
    const capY=flip?y+h-capHeight:y;
    ctx.fillStyle=gradient;ctx.fillRect(pipe.x-capWidth,capY,width+2*capWidth,capHeight);ctx.strokeStyle='#c1ffe788';ctx.strokeRect(pipe.x-capWidth,capY,width+2*capWidth,capHeight);
  };
  drawPart(0,topEnd,true);drawPart(bottomStart,height-bottomStart,false);
}
function startFlappyLoop(){
  const canvas=document.querySelector('#flappy-canvas');
  if(!canvas||flappyFrame!==null)return;
  const flight=gameState.flappy;
  flappyPointerHandler=event=>{event.preventDefault();flappyInput();};
  flappyKeyHandler=event=>{if(event.code==='Space'&&activeGame==='flappy'&&!gameState.paused){event.preventDefault();flappyInput();}};
  canvas.addEventListener('pointerdown',flappyPointerHandler);
  window.addEventListener('keydown',flappyKeyHandler);
  flight.last=performance.now();
  const frame=now=>{
    if(activeGame!=='flappy'||gameState.paused||!gameState.flappy||gameState.finished){stopFlappyLoop();return;}
    const current=gameState.flappy;
    const delta=Math.min(.04,Math.max(0,(now-current.last)/1000));
    current.last=now;
    if(!advanceFlappy(delta)){stopFlappyLoop();return;}
    drawFlappy();
    const scoreNode=document.querySelector('#flappy-score');
    if(scoreNode)scoreNode.textContent=String(current.score);
    flappyFrame=requestAnimationFrame(frame);
  };
  flappyFrame=requestAnimationFrame(frame);
}
function stopFlappyLoop(){
  if(flappyFrame!==null)cancelAnimationFrame(flappyFrame);
  flappyFrame=null;
  if(flappyPointerHandler)document.querySelector('#flappy-canvas')?.removeEventListener('pointerdown',flappyPointerHandler);
  if(flappyKeyHandler)window.removeEventListener('keydown',flappyKeyHandler);
  flappyPointerHandler=null;flappyKeyHandler=null;
}
function flappyInput(){
  const flight=gameState.flappy;
  if(!flight||gameState.paused||gameState.finished)return;
  if(flight.status==='ready'){flight.status='running';playTone('start');}
  flight.bird.vy=-410*(flight.viewport?.scale||1);playTone('flap');
}
function advanceFlappy(delta){
  const flight=gameState.flappy,bird=flight.bird;
  const {width,height,scale}=flight.viewport||{width:960,height:600,scale:1};
  const floorHeight=42*scale;
  flight.elapsed+=delta;
  if(flight.status!=='running')return true;
  bird.vy+=1120*scale*delta;bird.y+=bird.vy*delta;
  const speed=Math.min(340*scale,(220+flight.score*7)*scale);
  const gap=Math.max(150*scale,(198-flight.score*2)*scale);
  const pipeSpacing=Math.max(240*scale,Math.min(600*scale,width*.36));
  if(!flight.pipes.length||flight.pipes[flight.pipes.length-1].x<width-pipeSpacing){
    const safeMargin=Math.max(68*scale,height*.12);
    const minGapY=gap/2+safeMargin;
    const maxGapY=height-floorHeight-gap/2-safeMargin;
    const gapY=maxGapY>minGapY?minGapY+Math.random()*(maxGapY-minGapY):height*.42;
    flight.pipes.push({x:width+40*scale,gapY,gap,scored:false});
  }
  for(const pipe of flight.pipes){
    pipe.x-=speed*delta;
    const pipeWidth=74*scale,capWidth=8*scale;
    if(!pipe.scored&&pipe.x+pipeWidth+capWidth<bird.x){pipe.scored=true;flight.score++;playTone('score');}
    const overlapping=bird.x+bird.radius>pipe.x-capWidth&&bird.x-bird.radius<pipe.x+pipeWidth+capWidth;
    const outsideGap=bird.y-bird.radius<pipe.gapY-pipe.gap/2||bird.y+bird.radius>pipe.gapY+pipe.gap/2;
    if(overlapping&&outsideGap){playTone('collision');finishGame(flight.score,false);return false;}
  }
  flight.pipes=flight.pipes.filter(pipe=>pipe.x>-100*scale);
  if(bird.y-bird.radius<0||bird.y+bird.radius>height-floorHeight){playTone('collision');finishGame(flight.score,false);return false;}
  return true;
}
function bindGame() {
  document.querySelector('#flappy-start')?.addEventListener('click',()=>{flappyInput();renderGame();});
  document.querySelectorAll('[data-tube]').forEach(b=>b.addEventListener('click',()=>{if(!gameState.paused)moveTube(Number(b.dataset.tube));}));
  document.querySelector('#sort-reset')?.addEventListener('click',()=>{sortSelected=null;initSort();renderGame();});
  document.querySelector('#sort-check')?.addEventListener('click',()=>{if(isSorted())finishGame(100+Math.max(0,100-gameState.moves*5));else toast('Not sorted yet — keep going!');});
  const callbacks={
    render:renderGame,
    complete:finishGame,
    restart:()=>startGame(activeGame,{daily:gameState.daily}),
    resetRound:()=>{gameState.finished=false;gameState.paused=false;gameState.countdown=0;},
    daily:()=>startGame(activeGame,{daily:true}),
    play:beginNewGame,
    playTone,
    toast,
    toggleSound:()=>{
      state.settings.sound=!state.settings.sound;
      localStorage.setItem(storageKey,JSON.stringify(state));
      renderGame();
    }
  };
  if(activeGame==='hiddenQuest')moduleCleanup=bindHiddenQuest(gameState.quest,callbacks);
}
function moveTube(i) {
  if(sortSelected===null){if(gameState.tubes[i].length)sortSelected=i;else toast('Choose a tube with a color first.');}
  else if(sortSelected===i){sortSelected=null;}
  else {
    const from=gameState.tubes[sortSelected],to=gameState.tubes[i],color=from[from.length-1];
    if(color && to.length<4 && (!to.length||to[to.length-1]===color)){
      let matchingRun=0;
      for(let index=from.length-1;index>=0&&from[index]===color;index--)matchingRun++;
      const pourCount=Math.min(matchingRun,4-to.length);
      for(let count=0;count<pourCount;count++)to.push(from.pop());
      playTone('pour');gameState.splashTube=i;
      if(splashTimer!==null)clearTimeout(splashTimer);
      splashTimer=window.setTimeout(()=>{if(gameState.splashTube===i)gameState.splashTube=null;splashTimer=null;},500);
      gameState.moves++;sortSelected=null;
      if(isSorted()){renderGame();completionTimer=window.setTimeout(()=>{completionTimer=null;finishGame(100+Math.max(0,100-gameState.moves*5));},150);return;}
    }
    else toast('Move that color to an empty tube or matching color.');
    sortSelected=null;
  }
  renderGame();
}
function isSorted() { return gameState.tubes.filter(t=>t.length).every(t=>t.length===4&&t.every(c=>c===t[0])) && gameState.tubes.filter(t=>t.length).length===gameState.colorCount; }
function finishGame(score, completed=true) {
  if(gameState.finished)return;
  if(activeGame==='flappy'&&gameState.flappy&&score>=gameState.flappy.targetScore)completed=true;
  gameState.finished=true;
  if(splashTimer!==null)clearTimeout(splashTimer);
  splashTimer=null;
  stopFlappyLoop();
  clearHiddenQuest(gameState.quest);
  if(activeGame==='flappy'&&gameState.flappy)gameState.flappy.status='over';
  const dailyKey=`${dateKey()}:${activeGame}`;
  state.profile.dailyChallengeClaims=Array.isArray(state.profile.dailyChallengeClaims)?state.profile.dailyChallengeClaims:[];
  const dailyAlreadyClaimed=Boolean(gameState.daily&&state.profile.dailyChallengeClaims.includes(dailyKey));
  const rewardEligible=completed&&(!gameState.daily||!dailyAlreadyClaimed);
  const earned=rewardEligible?awardCoins(Math.max(5,Math.round(score/10))):0;
  if(rewardEligible)state.profile.xp+=Math.max(10,Math.floor(score));
  const stars=completed?starsForGame(activeGame,score):0;
  if(rewardEligible){
    state.profile.gameLevels=state.profile.gameLevels||{sort:1,tap:1,blocks:1,flappy:1,merge2048:1,screwMaster:1,hiddenQuest:1,zombieSquad:1};
    state.profile.gameLevels[activeGame]=(Number(state.profile.gameLevels[activeGame])||gameState.level||1)+1;
    state.profile.gameStars=state.profile.gameStars||{};
    state.profile.gameStars[activeGame]=Math.max(Number(state.profile.gameStars[activeGame])||0,stars);
    if(gameState.daily){
      state.profile.dailyChallengeClaims.push(dailyKey);
      state.profile.dailyChallengeClaims=state.profile.dailyChallengeClaims.slice(-60);
    }
  }
  const achievementId=`first-win:${activeGame}`;
  state.profile.achievements=Array.isArray(state.profile.achievements)?state.profile.achievements:[];
  const achievementUnlocked=completed&&!state.profile.achievements.includes(achievementId);
  if(achievementUnlocked){
    state.profile.achievements.push(achievementId);
    logEvent('achievement_unlocked',{game:activeGame,achievement:achievementId});
  }
  if(completed)playTone('reward');
  state.stats.gamesPlayed++;if(completed)state.stats.levelsCompleted++;state.stats.totalScore+=score;
  const roundBest=Math.max(score,gameState.quest?.best||0);
  state.profile.bestScore=Math.max(state.profile.bestScore,roundBest);
  state.scores.unshift({game:activeGame,score,bestScore:roundBest,at:Date.now()});state.scores=state.scores.slice(0,100);
  logEvent(completed?'game_completed':'game_over',{game:activeGame,score,coins:earned,level:gameState.level,moves:gameState.moves||gameState.turn||0,daily:Boolean(gameState.daily),rewardEligible});
  renderGame();
  const old=document.querySelector('.game-stage');
  if(old){
    const endedTitles={flappy:'Flight over',hiddenQuest:"Time's up",zombieSquad:'Squad overrun'};
    const endedTitle=endedTitles[activeGame]||'Round ended';
    const endedCopy=activeGame==='flappy'?'Your flight score and best are saved. Try again to reach this level target.':activeGame==='zombieSquad'?'Your squad was overrun. Supplies and score are saved; reinforce the squad and try again.':`Your ${gameName(activeGame)} score is saved. Try another round!`;
    const levelLine=gameState.daily?'Daily challenge complete.':`${gameName(activeGame)} level ${gameState.level} cleared. Level ${state.profile.gameLevels[activeGame]} is unlocked.`;
    const rewardMessage=dailyAlreadyClaimed?'Today’s daily reward for this game was already collected.':earned===0?'Daily coin cap reached. Your score was still saved.':`✦ +${earned} coins earned`;
    const achievement=achievementUnlocked?'<div class="achievement-unlocked">✦ First victory badge unlocked</div>':'';
    const modal=document.createElement('div');
    modal.className='result-overlay';
    modal.innerHTML=`<div class="result-card"><div class="result-confetti">${completed?'✦':'↻'}</div><div class="eyebrow">${completed?'LEVEL COMPLETE':'ROUND ENDED'}</div><h2>${completed?'Level cleared!':endedTitle}</h2><p>${completed?levelLine:endedCopy}</p><div class="result-score">${score}<small>POINTS</small></div>${completed?`<div class="result-stars" aria-label="${stars} stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</div><div class="reward-line">${rewardMessage}</div>${rewardEligible?`<p class="reward-limit">Progress saved · +${Math.max(10,Math.floor(score))} XP</p>`:''}${achievement}`:'<div class="reward-line">Your score was saved. Clear a level to earn coins and XP.</div>'}<button class="primary-button" id="result-again">${completed?(gameState.daily?'Replay daily challenge →':'Next level →'):'Try again →'}</button><button class="text-button" id="result-home">Back to games</button></div>`;
    old.appendChild(modal);
    modal.querySelector('#result-again').onclick=()=>startGame(activeGame,{daily:gameState.daily});
    modal.querySelector('#result-home').onclick=()=>navigate('games');
  }
  localStorage.setItem(storageKey, JSON.stringify(state));
}
function toast(msg) {
  const existing=document.querySelector('.toast');existing?.remove();
  const el=document.createElement('div');el.className='toast';el.textContent=msg;document.body.appendChild(el);setTimeout(()=>el.remove(),2200);
}
function trackSession() {
  const now=Date.now();
  const today=dateKey(now);
  if(state.profile.lastActiveDate!==today){
    const yesterday=new Date(now);yesterday.setDate(yesterday.getDate()-1);
    state.profile.streak=state.profile.lastActiveDate===dateKey(yesterday.getTime())?state.profile.streak+1:1;
    state.profile.lastActiveDate=today;
  }
  const last=Number(sessionStorage.getItem(SESSION_KEY)||0);
  if(!last || now-last>30*60*1000){state.stats.sessions++;sessionStorage.setItem(SESSION_KEY,String(now));}
  logEvent('app_open',{session:sessionStorage.getItem(SESSION_KEY)||String(now)});
  localStorage.setItem(storageKey,JSON.stringify(state));
}
window.addEventListener('storage',()=>{state=loadState();if(currentView!=='admin')render();});
if(requiresPlayerSignIn())startPlayerAuth();
else{trackSession();render();}
