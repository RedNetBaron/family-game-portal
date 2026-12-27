import { Loading, GameMissing } from '../components/Loading';
import type { Member } from '../lib/useMember';
import { CategoryDashGame } from './categoryDash/CategoryDashGame';
import type { BaseGame } from './common/api';
import { useGame } from './common/Phases';
import { LetterGridGame } from './letterGrid/LetterGridGame';
import { TriviaGame } from './trivia/TriviaGame';
import { NumberTargetGame } from './numberTarget/NumberTargetGame';
import { MathSprintGame } from './mathSprint/MathSprintGame';
import { WordLadderGame } from './wordLadder/WordLadderGame';
import { WordGuessGame } from './wordGuess/WordGuessGame';
import { MemoryPokerGame } from './memoryPoker/MemoryPokerGame';
import { CubeCountGame } from './cubeCount/CubeCountGame';
import { LightTrailGame } from './lightTrail/LightTrailGame';
import { MiniCrosswordGame } from './miniCrossword/MiniCrosswordGame';

/** Opens a game by id, whatever its type. */
export function GameScreen({ gameId, member }: { gameId: string; member: Member }) {
  const game = useGame<BaseGame>(gameId);
  if (game === undefined) return <Loading text="Loading game" />;
  if (game === null) return <GameMissing />;
  if (game.type === 'trivia') return <TriviaGame gameId={gameId} member={member} />;
  if (game.type === 'numberTarget') return <NumberTargetGame gameId={gameId} member={member} />;
  if (game.type === 'mathSprint') return <MathSprintGame gameId={gameId} member={member} />;
  if (game.type === 'wordGuess') return <WordGuessGame gameId={gameId} member={member} />;
  if (game.type === 'wordLadder') return <WordLadderGame gameId={gameId} member={member} />;
  if (game.type === 'memoryPoker') return <MemoryPokerGame gameId={gameId} member={member} />;
  if (game.type === 'cubeCount') return <CubeCountGame gameId={gameId} member={member} />;
  if (game.type === 'miniCrossword') return <MiniCrosswordGame gameId={gameId} member={member} />;
  if (game.type === 'lightTrail') return <LightTrailGame gameId={gameId} member={member} />;
  if (game.type === 'categoryDash') return <CategoryDashGame gameId={gameId} member={member} />;
  return <LetterGridGame gameId={gameId} member={member} />;
}
