import { GAME_MODE } from '../gameMode';

export default function IntroPanel({
  authLoading,
  account,
  handleLogin,
  handleLogout,
  rightRailView,
  setRightRailView,
  gameMode,
  botGame,
  matchmaking,
  resetForNewGame,
  gameStatus,
  isCollapsed,
  setIsCollapsed,
}) {
  return (
    <section
      className={`intro-panel ${isCollapsed ? 'is-collapsed' : ''}`}
      aria-labelledby="page-title"
    >
      <div className="intro-panel-header">
        <h2 id="page-title">Chess Quest</h2>
        <button
          className="collapse-button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={isCollapsed ? 'Expand menu' : 'Collapse menu'}
        >
          {isCollapsed ? '☰' : '✕'}
        </button>
      </div>

      <div className="intro-panel-content">
        <div className="account-panel">
          {authLoading ? (
            <span className="account-status">Checking account...</span>
          ) : account ? (
            <>
              <span className="account-status">
                Connected as <strong>{account.username}</strong>
              </span>
              <button
                className="action-button secondary"
                type="button"
                onClick={handleLogout}
              >
                Log out
              </button>
            </>
          ) : (
            <button
              className="action-button"
              type="button"
              onClick={handleLogin}
            >
              Sign-in with Lichess
            </button>
          )}
        </div>

        <div className="account-panel" aria-label="Right rail view">
          <button
            className={`action-button secondary ${
              rightRailView === 'select-skin' ? 'active' : ''
            }`}
            type="button"
            onClick={() => setRightRailView('select-skin')}
          >
            Select Skin
          </button>

          <button
            className={`action-button secondary ${
              gameMode === GAME_MODE.LICHESS ||
              (rightRailView === 'game' && gameMode !== GAME_MODE.BOT)
                ? 'active'
                : ''
            }`}
            type="button"
            disabled={botGame.status === 'playing'}
            onClick={() => {
              if (gameMode === GAME_MODE.BOT && botGame.status === 'ended') {
                resetForNewGame();
              }
              setRightRailView('game');
            }}
          >
            VS Player
          </button>

          <button
            className={`action-button secondary ${
              gameMode === GAME_MODE.BOT || rightRailView === 'bot'
                ? 'active'
                : ''
            }`}
            type="button"
            disabled={matchmaking || gameMode === GAME_MODE.LICHESS}
            onClick={() =>
              setRightRailView(botGame.status === 'playing' ? 'game' : 'bot')
            }
          >
            Vs Bot
          </button>

          <button
            className={`action-button secondary ${
              rightRailView === 'info' ? 'active' : ''
            }`}
            type="button"
            onClick={() => setRightRailView('info')}
          >
            Controls
          </button>
        </div>

        {gameStatus && (
          <p className="game-status" aria-live="polite">
            {gameStatus}
          </p>
        )}
      </div>
    </section>
  );
}