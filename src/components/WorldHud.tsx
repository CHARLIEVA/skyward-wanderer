import { useEffect } from 'react';
import { ENCOUNTERS, WINGED_LIGHTS } from '../engine/terrain';
import { useWorldStore } from '../store/useWorldStore';
import { TouchIndicatorState } from '../engine/openWorldEngine';
import { WorldController } from './WorldCanvas';
import { CameraMode, CharacterPose, RadarState, TimeOfDay } from '../types/world';

const TIME_LABEL: Record<TimeOfDay, string> = {
  dawn: '晨曦',
  sunset: '晚霞',
  starlight: '星夜',
};

const CAM_LABEL: Record<CameraMode, string> = {
  follow: '标准',
  wide: '广角',
  close: '近景',
};

function SkyTimeIcon({ mode }: { mode: TimeOfDay }) {
  if (mode === 'starlight') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (mode === 'sunset') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 17h18M6 17a6 6 0 1 1 12 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M12 4v3M5.5 7.5l2 2M18.5 7.5l-2 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M12 2.5v2M12 19.5v2M4.8 4.8l1.4 1.4M17.8 17.8l1.4 1.4M2.5 12h2M19.5 12h2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M8 7.5h8M8 11.5h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CameraSwitchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M15 10l4.5-2.5v9L15 14v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M11 5L6 9H3v6h3l5 4V5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      {muted ? (
        <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path
          d="M15.5 8.5a5 5 0 0 1 0 7M18.6 6a8.5 8.5 0 0 1 0 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/**
 * 原神风左上角极简小地图罗盘：实时显示相机朝向与六大跨次元街区相对方位
 */
function MiniCompassRadar({ radar, discovered }: { radar: RadarState; discovered: string[] }) {
  const cosC = Math.cos(radar.camYaw);
  const sinC = Math.sin(radar.camYaw);
  const maxRange = 64;

  return (
    <div className="mini-radar" title="大世界方位罗盘">
      <div className="radar-ring-inner" />
      <span className="radar-north" style={{ transform: `translate(-50%, -50%) rotate(${radar.camYaw}rad)` }}>
        N
      </span>
      {ENCOUNTERS.map((enc) => {
        const dx = enc.x - radar.x;
        const dz = enc.z - radar.z;
        // 旋转至相机空间（屏幕上方 = 相机前方 -Z）
        const rx = dx * cosC - dz * sinC;
        const ry = dx * sinC + dz * cosC;
        const dist = Math.hypot(rx, ry);
        const clamped = Math.min(26, (dist / maxRange) * 26);
        const px = dist > 0.1 ? (rx / dist) * clamped : 0;
        const py = dist > 0.1 ? (ry / dist) * clamped : 0;
        const isDone = discovered.includes(enc.id);
        return (
          <span
            key={enc.id}
            className={`radar-dot ${isDone ? 'is-found' : ''}`}
            style={{ transform: `translate(${px}px, ${py}px)` }}
          />
        );
      })}
      <span
        className="radar-player-arrow"
        style={{ transform: `rotate(${radar.camYaw - radar.facingYaw + Math.PI}rad)` }}
      />
    </div>
  );
}

export function WorldHud({
  controller,
  touchIndicator,
}: {
  controller: WorldController | null;
  touchIndicator: TouchIndicatorState;
}) {
  const view = useWorldStore((s) => s.view);
  const timeOfDay = useWorldStore((s) => s.timeOfDay);
  const cameraMode = useWorldStore((s) => s.cameraMode);
  const photoPose = useWorldStore((s) => s.photoPose);
  const playableCharacter = useWorldStore((s) => s.playableCharacter);
  const muted = useWorldStore((s) => s.muted);
  const discoveredEncounters = useWorldStore((s) => s.discoveredEncounters);
  const collectedLights = useWorldStore((s) => s.collectedLights);
  const wingEnergy = useWorldStore((s) => s.wingEnergy);
  const maxWingEnergy = useWorldStore((s) => s.maxWingEnergy);
  const isGliding = useWorldStore((s) => s.isGliding);
  const ridingBroom = useWorldStore((s) => s.ridingBroom);
  const sitting = useWorldStore((s) => s.sitting);
  const anemoFlightLeft = useWorldStore((s) => s.anemoFlightLeft);
  const sodaBuffLeft = useWorldStore((s) => s.sodaBuffLeft);
  const currentBiomeName = useWorldStore((s) => s.currentBiomeName);
  const nearPrompt = useWorldStore((s) => s.nearPrompt);
  const activeInteraction = useWorldStore((s) => s.activeInteraction);
  const radar = useWorldStore((s) => s.radar);
  const poemToast = useWorldStore((s) => s.poemToast);

  const startExploring = useWorldStore((s) => s.startExploring);
  const toggleJournal = useWorldStore((s) => s.toggleJournal);
  const togglePhotoMode = useWorldStore((s) => s.togglePhotoMode);
  const setPhotoPose = useWorldStore((s) => s.setPhotoPose);
  const togglePlayableCharacter = useWorldStore((s) => s.togglePlayableCharacter);
  const cycleCameraMode = useWorldStore((s) => s.cycleCameraMode);
  const cycleTimeOfDay = useWorldStore((s) => s.cycleTimeOfDay);
  const toggleMute = useWorldStore((s) => s.toggleMute);
  const clearPoemToast = useWorldStore((s) => s.clearPoemToast);

  useEffect(() => {
    if (!poemToast) return;
    const tid = window.setTimeout(() => clearPoemToast(), 5600);
    return () => window.clearTimeout(tid);
  }, [poemToast, clearPoemToast]);

  const themeClass = `theme-${timeOfDay}`;

  // ==================== 1. 封面标题界面 ====================
  if (view === 'TITLE') {
    return (
      <div className={`world-hud ${themeClass}`}>
        <div className="top-row">
          <div className="glass-badge">
            <span className="gold-dot" />
            <span>GENSHIN NPR · 三渲二跨次元大世界</span>
          </div>
          <div className="top-actions">
            <button
              type="button"
              className="glass-btn"
              data-testid="btn-char-switch"
              onClick={togglePlayableCharacter}
              title="切换原神出战角色：荧 / 芙宁娜 (X)"
            >
              <span>{playableCharacter === 'lumine' ? '✨ 角色:荧' : '👑 角色:芙宁娜'}</span>
            </button>
            <button
              type="button"
              className="glass-btn"
              data-testid="btn-time-cycle"
              onClick={cycleTimeOfDay}
              title="切换晨曦/晚霞/星夜 (T)"
            >
              <SkyTimeIcon mode={timeOfDay} />
              <span>{TIME_LABEL[timeOfDay]}</span>
            </button>
            <button type="button" className="glass-icon" aria-label="静音" onClick={toggleMute}>
              <SoundIcon muted={muted} />
            </button>
          </div>
        </div>

        <header className="hero-header">
          <h1 className="hero-title">微光行者</h1>
          <div className="hero-sub">SKYWARD WANDERER · CEL EDITION</div>
          <p className="hero-desc">
            原神三渲二旅行者 × 六大精细街区奇遇——
            <br />
            漫步<strong>东京 24H 便利店、纽约摩天楼、上海外滩、东南亚海岛、霍格沃茨与天空岛</strong>，施展<strong>风神浮空、飞天扫帚与火花传送门</strong>
          </p>
        </header>

        <footer className="title-footer">
          <div className="gesture-pills">
            <span>滑动 / WASD · 防穿模漫游</span>
            <span>▲上升 / ▼下降 · 自由升降</span>
            <span>三大元素魔法 · 13 处场景交互</span>
          </div>
          <button
            type="button"
            className="btn-launch"
            data-testid="btn-enter-world"
            onClick={startExploring}
          >
            踏入大世界
          </button>
        </footer>
      </div>
    );
  }

  // ==================== 2. 留影相机模式（功能交互 · 隐藏主 HUD 拍明信片） ====================
  if (view === 'PHOTO') {
    const poses: Array<{ id: CharacterPose; label: string }> = [
      { id: 'normal', label: '自然待机' },
      { id: 'wave', label: '元气挥手' },
      { id: 'cheer', label: '欢呼雀跃' },
    ];
    return (
      <div className={`world-hud ${themeClass}`}>
        <div className="photo-grid-overlay" />
        <header className="top-row">
          <div className="glass-badge">
            <span className="gold-dot" />
            <span>留影相机 · 拖动屏幕 360° 构图</span>
          </div>
          <div className="top-actions">
            <button type="button" className="glass-btn" onClick={() => controller?.adjustZoom(-0.14)}>
              放大 +
            </button>
            <button type="button" className="glass-btn" onClick={() => controller?.adjustZoom(0.14)}>
              缩小 -
            </button>
            <button type="button" className="glass-btn" onClick={cycleTimeOfDay}>
              <SkyTimeIcon mode={timeOfDay} />
              <span>{TIME_LABEL[timeOfDay]}</span>
            </button>
            <button type="button" className="glass-btn" data-testid="btn-photo-exit" onClick={togglePhotoMode}>
              退出留影
            </button>
          </div>
        </header>

        <footer className="photo-bottom-bar">
          <div className="pose-group">
            {poses.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`glass-btn ${photoPose === p.id ? 'is-active-pill' : ''}`}
                onClick={() => setPhotoPose(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn-photo-shutter"
            data-testid="btn-photo-capture"
            onClick={() => controller?.capturePhoto()}
          >
            📷 保存明信片 PNG
          </button>
        </footer>
      </div>
    );
  }

  // ==================== 3. 漫游中 HUD（方位罗盘 + 镜头切换回正 + 上升下降 + 三大魔法 + 场景互动） ====================
  const thumbDx = touchIndicator.currX - touchIndicator.originX;
  const thumbDy = touchIndicator.currY - touchIndicator.originY;
  const thumbDist = Math.hypot(thumbDx, thumbDy);
  const clampedDist = Math.min(46, thumbDist);
  const knobX = thumbDist > 1 ? (thumbDx / thumbDist) * clampedDist : 0;
  const knobY = thumbDist > 1 ? (thumbDy / thumbDist) * clampedDist : 0;

  return (
    <div className={`world-hud ${themeClass}`}>
      {touchIndicator.active && (
        <div
          className="floating-touch-ring"
          style={{
            left: touchIndicator.originX,
            top: touchIndicator.originY,
          }}
        >
          <div
            className="floating-touch-knob"
            style={{
              transform: `translate(${knobX}px, ${knobY}px)`,
            }}
          />
        </div>
      )}

      {/* 顶部栏：罗盘 + 区域/风之翼能量/Buff + 镜头切换/回正/留影/手账/天色 */}
      <header className="top-row">
        <div className="top-left-cluster">
          <MiniCompassRadar radar={radar} discovered={discoveredEncounters} />
          <div className="status-stack">
            <div className="biome-pill">
              <span className="biome-name" data-testid="hud-biome">
                {currentBiomeName}
              </span>
              <span className="pill-sep" />
              <div className="wing-dots" title="苍天风之翼能量">
                {Array.from({ length: maxWingEnergy }).map((_, i) => (
                  <span
                    key={i}
                    className={`wing-dot ${wingEnergy >= i + 0.85 ? 'is-full' : wingEnergy > i ? 'is-half' : ''}`}
                  />
                ))}
              </div>
            </div>

            {(ridingBroom || anemoFlightLeft > 0 || sodaBuffLeft > 0 || sitting) && (
              <div className="buff-row">
                {ridingBroom && <span className="buff-chip is-gold">🧹 光轮2000飞行中</span>}
                {anemoFlightLeft > 0 && <span className="buff-chip is-emerald">🌀 风域浮空 {anemoFlightLeft}s</span>}
                {sodaBuffLeft > 0 && <span className="buff-chip is-cyan">🥤 疾风元气 {sodaBuffLeft}s</span>}
                {sitting && <span className="buff-chip">🪑 观景小憩中</span>}
              </div>
            )}
          </div>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="glass-btn"
            data-testid="btn-char-switch"
            onClick={togglePlayableCharacter}
            title="切换原神角色：旅行者·荧 / 水神·芙宁娜 (X)"
          >
            <span>{playableCharacter === 'lumine' ? '✨ 荧' : '👑 芙宁娜'}</span>
          </button>
          <button
            type="button"
            className="glass-btn"
            data-testid="btn-camera-mode"
            onClick={cycleCameraMode}
            title="切换镜头景别 (V) · 滚轮可自由缩放"
          >
            <CameraSwitchIcon />
            <span>镜头:{CAM_LABEL[cameraMode]}</span>
          </button>
          <button
            type="button"
            className="glass-btn"
            data-testid="btn-camera-reset"
            onClick={() => controller?.recenterCamera()}
            title="镜头回正至角色正后方 (C)"
          >
            <span>🎯</span>
            <span className="hide-xs">回正</span>
          </button>
          <button
            type="button"
            className="glass-btn"
            data-testid="btn-photo-mode"
            onClick={togglePhotoMode}
            title="开启留影相机模式 (P)"
          >
            <span>📷</span>
            <span className="hide-xs">留影</span>
          </button>
          <button
            type="button"
            className="glass-btn"
            data-testid="btn-journal"
            onClick={toggleJournal}
            title="奇遇手账与快速传送 (J)"
          >
            <BookIcon />
            <span>
              {discoveredEncounters.length}/{ENCOUNTERS.length}
            </span>
            <span className="light-count">· 翼 {collectedLights.length}/{WINGED_LIGHTS.length}</span>
          </button>
          <button
            type="button"
            className="glass-btn"
            data-testid="btn-time-cycle"
            onClick={cycleTimeOfDay}
            title="切换天色 (T)"
          >
            <SkyTimeIcon mode={timeOfDay} />
            <span className="hide-xs">{TIME_LABEL[timeOfDay]}</span>
          </button>
          <button type="button" className="glass-icon" aria-label="静音" onClick={toggleMute}>
            <SoundIcon muted={muted} />
          </button>
        </div>
      </header>

      {/* 奇遇与交互反馈诗意浮条 */}
      {poemToast && (
        <aside key={poemToast.id} className="poem-toast" data-testid="poem-toast" onClick={clearPoemToast}>
          <div className="poem-eyebrow">{poemToast.eyebrow}</div>
          <div className="poem-title">{poemToast.title}</div>
          <div className="poem-line">{poemToast.line}</div>
        </aside>
      )}

      {/* 右下角原神风半透明魔法 & 升降飞行操控组 */}
      <div className="action-dock" onPointerDown={(e) => e.stopPropagation()}>
        {/* 靠近可互动建筑/道具时动态亮起的上下文交互键 (E) */}
        {activeInteraction && (
          <button
            type="button"
            className={`context-interact-btn cat-${activeInteraction.category}`}
            data-testid="btn-context-interact"
            onClick={() => controller?.interact()}
          >
            <span className="ctx-icon">{activeInteraction.icon}</span>
            <span className="ctx-text">{activeInteraction.label}</span>
            <kbd className="ctx-key">E</kbd>
          </button>
        )}

        <div className="dock-controls-row">
          {/* 三大主动跨次元魔法技能 (Keys 1 / 2 / 3) */}
          <div className="spell-bar">
            <button
              type="button"
              className="orb-btn orb-gold"
              data-testid="btn-spell-patronus"
              onClick={() => controller?.castSpell('patronus')}
              title="魔法 1：星辉护卫 · 呼神共鸣 (1 / F)"
            >
              <span className="orb-glyph">✨</span>
              <span className="orb-label">星辉</span>
            </button>
            <button
              type="button"
              className={`orb-btn orb-emerald ${anemoFlightLeft > 0 ? 'is-active' : ''}`}
              data-testid="btn-spell-anemo"
              onClick={() => controller?.castSpell('anemo_vortex')}
              title="魔法 2：风神浮空阵 · 展开苍天风之翼冲天 (2)"
            >
              <span className="orb-glyph">🌀</span>
              <span className="orb-label">风域</span>
            </button>
            <button
              type="button"
              className="orb-btn orb-orange"
              data-testid="btn-spell-portal"
              onClick={() => controller?.castSpell('strange_gate')}
              title="魔法 3：奇异博士火花传送门 (3)"
            >
              <span className="orb-glyph">🟠</span>
              <span className="orb-label">火花门</span>
            </button>
            <button
              type="button"
              className={`orb-btn orb-violet ${ridingBroom ? 'is-active' : ''}`}
              data-testid="btn-toggle-broom"
              onClick={() => controller?.toggleBroom()}
              title="召唤 / 收起光轮 2000 飞天扫帚 (B)"
            >
              <span className="orb-glyph">🧹</span>
              <span className="orb-label">{ridingBroom ? '下帚' : '扫帚'}</span>
            </button>
          </div>

          {/* 显式垂直上升 / 下降长按按钮组 (Space / Q) */}
          <div className="altitude-col">
            <button
              type="button"
              className="alt-btn alt-up"
              data-testid="btn-ascend"
              title="跳跃 / 长按持续上升飞行 (Space)"
              onPointerDown={() => controller?.setAscendHeld(true)}
              onPointerUp={() => controller?.setAscendHeld(false)}
              onPointerLeave={() => controller?.setAscendHeld(false)}
              onPointerCancel={() => controller?.setAscendHeld(false)}
            >
              <span>▲</span>
              <small>上升</small>
            </button>
            <button
              type="button"
              className="alt-btn alt-down"
              data-testid="btn-descend"
              title="长按下降 / 收翼精准降落 (Q / Shift)"
              onPointerDown={() => controller?.setDescendHeld(true)}
              onPointerUp={() => controller?.setDescendHeld(false)}
              onPointerLeave={() => controller?.setDescendHeld(false)}
              onPointerCancel={() => controller?.setDescendHeld(false)}
            >
              <span>▼</span>
              <small>下降</small>
            </button>
          </div>
        </div>
      </div>

      {/* 底部轻柔提示 */}
      <footer className="bottom-whisper-wrap">
        <div className={`bottom-whisper ${nearPrompt ? 'is-prompt' : ''}`}>
          {nearPrompt
            ? nearPrompt
            : ridingBroom
              ? '骑乘光轮 2000 飞行中 · 按住「▲上升 / ▼下降」自由升降'
              : isGliding
                ? '苍天风之翼滑翔中 · 按住「▲上升 / ▼下降」调节高度'
                : '滑动/WASD 行走 · 右下施放风域/火花门/扫帚与升降 · 滑上屏或右键环视'}
        </div>
      </footer>

      {/* 跨次元奇遇手账弹窗 */}
      {view === 'JOURNAL' && (
        <div className="journal-backdrop" data-testid="modal-journal" onClick={toggleJournal}>
          <section className="journal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="journal-head">
              <div>
                <div className="journal-eyebrow">MULTIVERSE ENCOUNTER JOURNAL</div>
                <h2 className="journal-title">
                  跨次元奇遇手账 ({discoveredEncounters.length}/{ENCOUNTERS.length})
                </h2>
              </div>
              <button type="button" className="glass-btn" onClick={toggleJournal}>
                继续漫游
              </button>
            </div>

            <div className="journal-grid">
              {ENCOUNTERS.map((enc) => {
                const found = discoveredEncounters.includes(enc.id);
                return (
                  <div key={enc.id} className={`enc-card ${found ? 'is-found' : ''}`}>
                    <div className="enc-card-head">
                      <span className="enc-tag">{enc.biomeLabel}</span>
                      <span className={`enc-state ${found ? 'done' : ''}`}>{found ? '已邂逅' : '待发现'}</span>
                    </div>
                    <div className="enc-name">{enc.name}</div>
                    <div className="enc-hint">{found ? enc.poemLine : enc.hint}</div>
                    <button
                      type="button"
                      className="enc-warp-btn"
                      data-testid={`warp-${enc.id}`}
                      onClick={() => {
                        const offsetZ = enc.z > 20 ? -6.8 : 6.8;
                        controller?.teleportNear(enc.x, enc.z + offsetZ, enc.z > 20 ? Math.PI : 0);
                        toggleJournal();
                      }}
                    >
                      奇异门直达观赏
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
