import { useEffect, useRef } from 'react';
import { OpenWorldEngine, TouchIndicatorState } from '../engine/openWorldEngine';
import { MagicSpellId } from '../types/world';

export interface WorldController {
  teleportNear: (x: number, z: number, camYaw?: number) => void;
  honk: () => void;
  flap: () => void;
  setAscendHeld: (held: boolean) => void;
  setDescendHeld: (held: boolean) => void;
  recenterCamera: () => void;
  adjustZoom: (delta: number) => void;
  castSpell: (spell: MagicSpellId) => void;
  interact: () => void;
  toggleBroom: () => void;
  capturePhoto: () => string;
}

export function WorldCanvas({
  onReady,
  onTouchIndicator,
}: {
  onReady: (ctrl: WorldController) => void;
  onTouchIndicator: (t: TouchIndicatorState) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const engine = new OpenWorldEngine(el, onTouchIndicator);
    onReady({
      teleportNear: (x, z, yaw) => engine.teleportNear(x, z, yaw),
      honk: () => engine.emitCallWave(),
      flap: () => engine.jumpOrFlap(),
      setAscendHeld: (held) => engine.setAscendHeld(held),
      setDescendHeld: (held) => engine.setDescendHeld(held),
      recenterCamera: () => engine.recenterCamera(),
      adjustZoom: (d) => engine.adjustZoom(d),
      castSpell: (spell) => engine.castMagicSpell(spell),
      interact: () => engine.triggerContextInteraction(),
      toggleBroom: () => engine.toggleBroomAnywhere(),
      capturePhoto: () => engine.capturePhotoPng(),
    });
    return () => engine.dispose();
  }, [onReady, onTouchIndicator]);

  return <div ref={hostRef} className="world-canvas-host" />;
}
