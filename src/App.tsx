import { useEffect, useRef, useState } from 'react';
import { BunkerGameEngine } from './game/engine';
import type { ActiveSlot, HudSnapshot } from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { HudOverlay } from './components/HudOverlay';
import { ModalOverlay } from './components/ModalOverlay';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BunkerGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new BunkerGameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => engineRef.current?.startNewGame();
  const handleResume = () => engineRef.current?.togglePause();
  const handleNextLevel = () => engineRef.current?.nextLevel();
  const handleTitle = () => engineRef.current?.returnToTitle();
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleToggleMinimap = () => engineRef.current?.toggleMinimap();
  const handleSelectSlot = (slot: ActiveSlot) =>
    engineRef.current?.selectSlot(slot);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0d1012]">
      {/* Isolated WebGL canvas mount — React HUD state updates never recreate the engine */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {hud?.phase === 'title' && (
        <TitleOverlay
          bestLevel={hud.bestLevel}
          bestVictoryTime={hud.bestVictoryTime}
          onStart={handleStart}
        />
      )}

      {hud && hud.phase === 'playing' && (
        <HudOverlay
          hud={hud}
          onToggleMute={handleToggleMute}
          onToggleMinimap={handleToggleMinimap}
          onTogglePause={handleResume}
          onSelectSlot={handleSelectSlot}
        />
      )}

      {hud && (
        <ModalOverlay
          hud={hud}
          onResume={handleResume}
          onNextLevel={handleNextLevel}
          onRestart={handleStart}
          onTitle={handleTitle}
        />
      )}
    </div>
  );
}
