import { Award, Play, RotateCcw, Shield, Skull } from 'lucide-react';
import { MatchResult } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onReturnLobby: () => void;
}

export function PauseModal({ onResume, onRestart, onReturnLobby }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/75 p-4">
      <div
        role="dialog"
        aria-label="Game Paused"
        className="w-full max-w-sm rounded-lg border border-white/15 bg-[#0c121b] p-6 shadow-2xl space-y-5"
      >
        <h2 className="font-display text-2xl font-bold tracking-wide text-white text-center">
          Paused
        </h2>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0f14] font-display text-base font-bold cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Match</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-md border border-white/15 bg-[#151e2c] hover:border-white/30 text-white text-sm font-medium cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Match</span>
          </button>
          <button
            type="button"
            onClick={onReturnLobby}
            className="w-full py-2.5 rounded-md border border-white/10 text-slate-300 hover:text-white text-sm font-medium cursor-pointer"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  result: MatchResult;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export function GameOverModal({ result, onPlayAgain, onReturnLobby }: GameOverModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/80 p-4">
      <div
        role="dialog"
        aria-label={result.victory ? 'Victory' : 'Match Ended'}
        className={`w-full max-w-md rounded-lg border p-6 shadow-2xl space-y-5 bg-[#0c121b] ${
          result.victory ? 'border-amber-400/70' : 'border-rose-500/45'
        }`}
      >
        <div className="text-center space-y-1">
          <div className="flex justify-center mb-2">
            {result.victory ? (
              <Award className="w-11 h-11 text-amber-400" />
            ) : (
              <Skull className="w-11 h-11 text-rose-400" />
            )}
          </div>
          <h2
            className={`font-display text-3xl font-bold tracking-wider ${
              result.victory ? 'text-amber-400' : 'text-white'
            }`}
          >
            {result.victory ? 'BOOYAH!' : 'ELIMINATED'}
          </h2>
          <div className="text-xs text-slate-400">
            Rank #{result.placement} of {result.totalCombatants} · {result.mapName} ·{' '}
            {result.modeName}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-md bg-[#121a26] border border-white/10 text-center">
            <div className="text-[10px] text-slate-400">KILLS</div>
            <div className="font-mono-num text-2xl font-bold text-amber-300">{result.kills}</div>
            <div className="text-[10px] text-slate-500">Best {result.bestKills}</div>
          </div>
          <div className="p-3 rounded-md bg-[#121a26] border border-white/10 text-center">
            <div className="text-[10px] text-slate-400">DAMAGE</div>
            <div className="font-mono-num text-2xl font-bold text-white">
              {result.damageDealt}
            </div>
            <div className="text-[10px] text-slate-500">{result.headshots} HS</div>
          </div>
          <div className="p-3 rounded-md bg-[#121a26] border border-white/10 text-center">
            <div className="text-[10px] text-slate-400">TIME</div>
            <div className="font-mono-num text-2xl font-bold text-white">
              {result.survivalSec}s
            </div>
            <div className="text-[10px] text-slate-500">{result.glooDeployed} Gloo</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-emerald-300">
          <Shield className="w-3.5 h-3.5" />
          <span>Anti-Cheat Integrity Verified · Trust Score {result.trustScore}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0f14] font-display text-base font-bold cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Again</span>
          </button>
          <button
            type="button"
            onClick={onReturnLobby}
            className="px-4 py-3 rounded-md border border-white/15 bg-[#151e2c] hover:border-white/30 text-slate-200 text-sm font-medium cursor-pointer"
          >
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
