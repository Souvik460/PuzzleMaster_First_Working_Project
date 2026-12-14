# PuzzleMaster — local arcade prototype

A browser-playable mini-game collection with a local admin dashboard and a localhost-bound authentication service.

## Included in this first version
- Color Sort mini game with glass styling, grouped pours, and level progression
- Tap Away number-sequence mini game with raised cube styling
- Block Fit 2×2 placement mini game
- Sky Hopper, an original canvas-based flap-and-gate game
- Merge 2048, with merge-once scoring, undo, keyboard/swipe controls, and a goal that rises from 2048 as levels advance
- Screw Master, with exposed screw racks, a limited transfer tray, matching boxes, hints, and undo
- Hidden Quest, with eight original SVG locations, clickable object targets, a timer, and hints
- Coins, scores, recent activity and local persistence
- Admin dashboard with local event stream, summary cards, simple charts and CSV export
- Responsive layout for desktop and mobile browsers

## Current experience upgrade
- Premium dark arcade styling with animated, CSS-rendered 3D game artwork and responsive layouts.
- Home screen progression banner, XP/levels, daily login reward, daily play mission and player streak.
- A weekly challenge awards +40 coins once per week for three completed non-daily rounds; daily challenge rewards are tracked separately and cannot be replayed for repeat XP or coins on the same day.
- Every game saves its unlocked level locally. Color Sort adds colors as levels rise; Tap Away adds number tiles; Block Fit expands its grid and objective; Sky Hopper raises its gate target.
- A daily cap of 120 coins across gameplay and bonus claims; daily challenge rewards are tracked once per game and date, daily rewards can only be claimed once per date, and the play mission requires a completed game.
- Short synthesized Web Audio effects with a sound toggle; motion can be disabled from the player profile and reduced-motion preferences are respected.
- Game countdown, pause/resume and restart controls. Existing game rules, local profile, coins, scores and history remain in the browser.
- Game cards show each game's local best score. Profile includes XP progress and sound/motion preferences.
- Profile avatars include selectable animal designs and local PNG, JPEG, WebP, or GIF uploads up to 512 KB.
- Game portal layout includes a live game search, Puzzle/Arcade/Brain category filters, and responsive, image-first cards for all seven games.
- Network visitors are shown a Firebase Gmail/password sign-in gate. Players can start playing immediately after creating an account; email verification is not required. Each signed-in account uses a separate local progress key.
- The VIP profile preview shows Basic (₹49/month), Standard (₹99/month), and Yearly (₹999/year) plans. It is not a purchase flow; no payments or premium unlocks are active.
- Sky Hopper includes gravity, flap input, pipe collision, increasing difficulty, flight-level goals, and animated canvas themes that change at score and 20-coin milestones.

Decorative depth effects use CSS and original canvas drawing rather than downloaded models or a WebGL scene. The liquid pour is a lightweight visual effect, not a full fluid simulation. Online leaderboards, cloud sync, real-time analytics, and revenue reporting are not connected.

## Requirements
- Windows 10/11
- Node.js LTS (https://nodejs.org/)
- VS Code (https://code.visualstudio.com/)
- Chrome or Edge

## Run on Windows
1. Extract the ZIP file.
2. Open the `PuzzleMaster` folder in VS Code.
3. In VS Code choose Terminal → New Terminal.
4. Run:

   ```bash
   npm install
   npm run dev
   ```

5. Open the local URL printed by the server, usually `http://localhost:5173`.

## Admin dashboard
- The Node server reads `PUZZLEMASTER_ADMIN_PASSWORD` from its process environment. It is not a Vite variable and must never be placed in `.env.local`, browser config, or source control. To restart the local server with a hidden password prompt in PowerShell, stop the running server with `Ctrl+C`, then run this from the `PuzzleMaster` folder:

   ```powershell
   $secure = Read-Host "Admin password (16+ characters)" -AsSecureString
   $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
   try {
     $env:PUZZLEMASTER_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
     npm run dev
   } finally {
     [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
     Remove-Item Env:PUZZLEMASTER_ADMIN_PASSWORD -ErrorAction SilentlyContinue
   }
   ```

- Choose a unique password of at least 16 characters. The prompt does not echo it; it exists in the server process environment only while the server is running. The app has no default admin password.
- Open the dashboard from the server machine at `http://localhost:5173` or `http://127.0.0.1:5173`.
- Admin endpoints verify the loopback client address and local Host header. Passwords are checked server-side; sessions use an HttpOnly, SameSite cookie, expire after one hour, and are kept in memory. Repeated failed sign-ins are rate-limited.
- Do not use a real admin password on a shared or publicly exposed development machine. This local setup is not a substitute for production identity management.

## Required Firebase setup for network players
1. Create a Firebase project and register a Web app.
2. In Firebase Authentication, enable the Email/Password provider. Add the deployed HTTPS domain (`puzzlemaster.web.app`) to Firebase's authorized domains.
3. Copy `.env.example` to `.env.local` and fill in the Web app's `apiKey`, `authDomain`, `projectId`, and `appId`. These are Firebase client settings, not service-account credentials; never put an Admin SDK private key in Vite variables.
4. Run `npm install` and `npm run dev` locally, or make these variables available during `npm run build` for deployment. The local `.env.local` file is ignored; the configured public Web app settings are already saved there on this machine. If the values are missing in another checkout, network users will see a setup warning and cannot access the app.
5. Account creation and sign-in accept `@gmail.com` addresses with a player-chosen password. New players are signed in immediately and can access the dashboard and games without a verification email. Password reset is available from the sign-in form.

Firebase Auth verifies account credentials. Scores, coins, avatars, and profile progress are still stored only in each browser's localStorage; they are not synced, server-authoritative, or suitable for paid entitlements or trusted leaderboards.

## VIP plan preview
The profile displays Basic at ₹49/month, Standard at ₹99/month, and Yearly at ₹999/year. Players can save a local plan preference, but this is not a subscription: no checkout, payment, or premium feature unlock is active. Listed avatar/theme benefits are planned and are not represented as available until built. Real purchases require a billing provider, server-side purchase verification, consumer disclosures, and a production entitlement service.

## Deploy to Firebase Hosting
1. Make sure `.env.local` contains the Firebase Web app client settings, or set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` in the deployment environment.
2. Ensure the Firebase project is `puzzle-master-b2de2`, the Hosting site ID `puzzlemaster` exists, and `puzzlemaster.web.app` is added to Firebase Authentication's authorized domains. The Hosting site alias is in `.firebaserc`/`firebase.json`.
3. Install and authenticate the Firebase CLI: `npm install -g firebase-tools`, then `firebase login`.
4. From the `PuzzleMaster` folder, run `npm run deploy:hosting`. This builds the Vite app and deploys `dist/` with SPA rewrites and basic security/cache headers.

The admin API in `server.js` is deliberately localhost-only and is not deployed to Firebase Hosting. Configure an administrator password only on a trusted local server environment; do not expose this prototype server to the public internet.

## Build production web files
```bash
npm run build
npm run start
```

## Run focused game-logic tests
```bash
npm test
```
The tests cover 2048 merge and game-over rules, screw-layout solvability, and the eight Hidden Quest scenes and their target objects.
The production files are created in `dist/`. `npm run start` serves them with the same localhost-only admin API checks.

## Important limitations — read before publishing
This is a first MVP, not a production-ready online game service:
- Data is stored in the current browser's `localStorage`; it does not sync between devices or users.
- The admin metrics represent this browser profile only.
- "Reward claims" are demo game events, not actual ad impressions or ad revenue.
- Admin sign-in uses the local Node server and remains unavailable on Firebase Hosting. Dashboard analytics still read the current browser's localStorage; there is no shared admin data store.
- Firebase Authentication UI is integrated but needs your Firebase web configuration and enabled Email/Password provider. Cloud profiles/leaderboards, online presence, AdMob SDK, real payments, and Play Store packaging are not connected.
- Admin sessions are in-memory and cleared when the server restarts. Never store credentials in source files.
- Color Sort uses a deterministic, solvable level template with two empty tubes; it is not a randomized puzzle generator or full fluid simulation.
- Block Fit ends the round when no 2×2 placement remains; unfinished rounds are recorded without awarding coins or counting as a completed challenge.
- For network access, Firebase project setup is required (see below). Without valid Firebase web settings, the app fails closed and displays setup instructions rather than allowing network visitors to play as guests. Localhost remains available for development.
- No shared server-side game state is configured; browser localStorage can be edited by the device owner and must not be trusted for competitive scores or purchases.

## Recommended next development milestone
1. Replace the Color Sort level templates with randomized, solver-verified layouts and implement full liquid physics if required.
2. Expand Tap Away into a camera-rotatable 3D cube puzzle.
3. Add Firebase Firestore with strict security rules for shared player data and server-validated game rewards.
4. Add a native Android wrapper with Capacitor.
5. Integrate Google Mobile Ads using official test ad units, then apply for production monetization when eligible.
6. Complete privacy policy, Data safety, content rating, testing and Play Store requirements.

Never click your own live ads or incentivize invalid ad activity.
