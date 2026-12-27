import { useEffect, useState } from 'react';
import { joinInProgress, signOutMember } from './lib/account';
import { useHash } from './lib/useHash';
import { useMember, type Member } from './lib/useMember';
import { useWaiting } from './lib/useWaiting';
import { SettingsButton } from './pages/SettingsSheet';
import { WhosOnlineButton } from './pages/WhosOnline';
import { Chat } from './pages/Chat';
import { CategoryDashSetup } from './games/categoryDash/CategoryDashSetup';
import { GameScreen } from './games/GameScreen';
import { TriviaSetup } from './games/trivia/TriviaSetup';
import { LetterGridSetup } from './games/letterGrid/LetterGridSetup';
import { Games } from './pages/Games';
import { Scores } from './pages/Scores';
import { LogoSheet } from './pages/LogoSheet';
import { PlayCounts } from './pages/PlayCounts';
import { PasswordHelp } from './pages/PasswordHelp';
import { DailyWord } from './games/dailyWord/DailyWord';
import { DailyTarget } from './games/numberTarget/DailyTarget';
import { WordGuessSetup } from './games/wordGuess/WordGuessSetup';
import { NumberTargetSetup } from './games/numberTarget/NumberTargetSetup';
import { MathSprintSetup } from './games/mathSprint/MathSprintSetup';
import { WordLadderSetup } from './games/wordLadder/WordLadderSetup';
import { DailyLadder } from './games/wordLadder/DailyLadder';
import { LightTrailSetup } from './games/lightTrail/LightTrailSetup';
import { MemoryPokerSetup } from './games/memoryPoker/MemoryPokerSetup';
import { CubeCountSetup } from './games/cubeCount/CubeCountSetup';
import { DailyCubes } from './games/cubeCount/DailyCubes';
import { MiniCrosswordSetup } from './games/miniCrossword/MiniCrosswordSetup';
import { DailyCrossword } from './games/miniCrossword/DailyCrossword';
import { DailyTrivia } from './games/trivia/DailyTrivia';
import { DailySprint } from './games/mathSprint/DailySprint';
import { DailyPoker } from './games/memoryPoker/DailyPoker';
import { DailyLetterGrid } from './games/letterGrid/DailyLetterGrid';
import { DailyDash } from './games/categoryDash/DailyDash';
import { Welcome } from './pages/Welcome';
import { ConnectionBanner } from './components/ConnectionBanner';
import { HowToPlayHost } from './components/HowToPlay';
import { InstallTip } from './components/InstallTip';
import { ChristmasPopup, christmasDue } from './components/ChristmasPopup';
import { DailyWinnerPopup, useDailyWinner } from './components/DailyWinnerPopup';
import { WhatsNewPopup } from './components/WhatsNewPopup';
import { Loading } from './components/Loading';

export function App() {
  const state = useMember();
  const hash = useHash();
  const invite = hash.match(/^#\/join\/([A-Za-z0-9_-]{4,64})$/)?.[1] ?? null;

  // A signed-in account that isn't a family member (outside of a join in
  // progress) is signed out so the sign-in form works normally.
  useEffect(() => {
    if (state.status === 'not-member' && !joinInProgress) signOutMember();
  }, [state.status]);

  // While joining, the new account briefly exists before it becomes a member,
  // so keep the join form on screen (and its error message, if the join fails).
  if (
    state.status === 'signed-out' ||
    state.status === 'not-member' ||
    (joinInProgress && state.status === 'loading')
  ) {
    return <Welcome invite={invite} />;
  }

  if (state.status === 'loading') {
    return <Loading />;
  }

  return <Shell member={state.member} hash={hash} />;
}

function Shell({ member, hash }: { member: Member; hash: string }) {
  const waiting = useWaiting(member.uid);
  const [logoOpen, setLogoOpen] = useState(false);
  const [christmas, setChristmas] = useState(() => christmasDue(member.uid));
  const { win, ready: winReady, dismiss: dismissWin } = useDailyWinner(member.uid);
  const gameId = hash.match(/^#\/game\/([A-Za-z0-9]+)$/)?.[1] ?? null;
  const tab = gameId || hash.startsWith('#/games') ? 'games' : hash.startsWith('#/scores') ? 'scores' : 'chat';

  return (
    <div className="shell">
      <header className="top">
        <button className="brand" onClick={() => setLogoOpen(true)} aria-label="Show logo and invite link">
          <img src="/logo-badge.png" alt="" width="36" height="36" />
          Family Games
        </button>
        <div className="top-actions">
          <WhosOnlineButton member={member} />
          <SettingsButton member={member} />
          <ProfileMenu name={member.name} />
        </div>
      </header>
      <div className="content">
        <ConnectionBanner inGame={!!gameId || /^#\/games\/daily-/.test(hash)} />
        {gameId ? (
          <GameScreen key={gameId} gameId={gameId} member={member} />
        ) : hash === '#/games/daily-word' ? (
          <DailyWord member={member} />
        ) : hash === '#/games/daily-target' ? (
          <DailyTarget member={member} />
        ) : hash === '#/games/daily-ladder' ? (
          <DailyLadder member={member} />
        ) : hash === '#/games/daily-cubes' ? (
          <DailyCubes member={member} />
        ) : hash === '#/games/daily-crossword' ? (
          <DailyCrossword member={member} />
        ) : hash === '#/games/daily-trivia' ? (
          <DailyTrivia member={member} />
        ) : hash === '#/games/daily-sprint' ? (
          <DailySprint member={member} />
        ) : hash === '#/games/daily-poker' ? (
          <DailyPoker member={member} />
        ) : hash === '#/games/daily-dash' ? (
          <DailyDash member={member} />
        ) : hash === '#/games/daily-letter-grid' ? (
          <DailyLetterGrid member={member} />
        ) : tab === 'scores' ? (
          <Scores member={member} />
        ) : hash === '#/games/trivia' ? (
          <TriviaSetup member={member} />
        ) : hash === '#/games/word-guess' ? (
          <WordGuessSetup member={member} />
        ) : hash === '#/games/number-target' ? (
          <NumberTargetSetup member={member} />
        ) : hash === '#/games/math-sprint' ? (
          <MathSprintSetup member={member} />
        ) : hash === '#/games/word-ladder' ? (
          <WordLadderSetup member={member} />
        ) : hash === '#/games/light-trail' ? (
          <LightTrailSetup member={member} />
        ) : hash === '#/games/memory-poker' ? (
          <MemoryPokerSetup member={member} />
        ) : hash === '#/games/mini-crossword' ? (
          <MiniCrosswordSetup member={member} />
        ) : hash === '#/games/cube-count' ? (
          <CubeCountSetup member={member} />
        ) : hash === '#/games/category-dash' ? (
          <CategoryDashSetup member={member} />
        ) : hash === '#/games/letter-grid' ? (
          <LetterGridSetup member={member} />
        ) : hash === '#/play-counts' ? (
          <PlayCounts member={member} />
        ) : hash === '#/password-help' ? (
          <PasswordHelp member={member} />
        ) : tab === 'chat' ? (
          <Chat member={member} />
        ) : (
          <Games waiting={waiting} uid={member.uid} />
        )}
      </div>
      {logoOpen && <LogoSheet member={member} onClose={() => setLogoOpen(false)} />}
      <HowToPlayHost hash={hash} uid={member.uid} />
      {!gameId && !hash.startsWith('#/games/') && <InstallTip />}
      {/* One at a time: the Christmas greeting, then yesterday's Daily Winner, then What's new. */}
      {!gameId && !hash.startsWith('#/games/') &&
        (christmas ? (
          <ChristmasPopup uid={member.uid} name={member.name} onClose={() => setChristmas(false)} />
        ) : win ? (
          <DailyWinnerPopup key={win.day} win={win} uid={member.uid} name={member.name} onClose={dismissWin} />
        ) : (
          winReady && <WhatsNewPopup />
        ))}
      <nav className="tabs">
        <a className={tab === 'chat' ? 'active' : ''} href="#/chat">
          <img src="/icons/chat.png" alt="" width="34" height="34" />
          Chat
        </a>
        <a className={tab === 'games' ? 'active' : ''} href="#/games">
          <img src="/icons/games.png" alt="" width="34" height="34" />
          Games
          {waiting.length > 0 && <span className="tab-count" aria-label={`${waiting.length} waiting on you`}>{waiting.length}</span>}
        </a>
        <a className={tab === 'scores' ? 'active' : ''} href="#/scores">
          <img src="/icons/scores.png" alt="" width="34" height="34" />
          Scores
        </a>
      </nav>
    </div>
  );
}

function ProfileMenu({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="profile-menu">
      <button className="icon-btn" onClick={() => setOpen((o) => !o)} aria-label="Profile" aria-expanded={open}>
        <img src="/icons/profile.png" alt="" width="36" height="36" />
      </button>
      {open && (
        <div className="profile-pop card">
          <div className="hint">Signed in as</div>
          <strong>{name}</strong>
          <button className="link" onClick={signOutMember}>Sign out</button>
        </div>
      )}
    </div>
  );
}

