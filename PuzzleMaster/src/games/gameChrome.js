export function gameTopline(level, { daily = false, paused = false, coins = 0, soundOn = true } = {}) {
  return `<div class="game-topline">
    <button class="back-button" id="back-games" aria-label="Exit to games">← Exit</button>
    <span class="game-mode-label">LEVEL ${level}${daily ? ' · DAILY' : ''}</span>
    <div class="game-hud-actions">
      <span class="game-hud-coins" aria-label="${coins} coins">✦ ${coins}</span>
      <button class="game-hud-button" id="game-hud-sound" aria-label="${soundOn ? 'Mute sound' : 'Enable sound'}" title="${soundOn ? 'Mute sound' : 'Enable sound'}">${soundOn ? '♫' : '♪'}</button>
      <button class="game-hud-button" id="game-hud-restart" aria-label="Restart game" title="Restart">↻</button>
      <button class="secondary-button small-button" id="game-pause">${paused ? 'Resume' : 'Ⅱ Pause'}</button>
      <button class="game-hud-button" id="game-fullscreen" aria-label="Enter fullscreen" title="Fullscreen">⛶</button>
    </div>
  </div>`;
}
