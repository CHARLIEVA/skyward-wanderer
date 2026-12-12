import { useCallback, useState } from 'react';
import { TouchIndicatorState } from './engine/openWorldEngine';
import { WorldCanvas, WorldController } from './components/WorldCanvas';
import { WorldHud } from './components/WorldHud';

export function App() {
  const [controller, setController] = useState<WorldController | null>(null);
  const [touchIndicator, setTouchIndicator] = useState<TouchIndicatorState>({
    active: false,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
  });

  const handleReady = useCallback((ctrl: WorldController) => setController(ctrl), []);
  const handleTouch = useCallback((t: TouchIndicatorState) => setTouchIndicator(t), []);

  return (
    <main className="world-shell">
      <WorldCanvas onReady={handleReady} onTouchIndicator={handleTouch} />
      <WorldHud controller={controller} touchIndicator={touchIndicator} />
    </main>
  );
}
