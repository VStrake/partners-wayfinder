import { getProperty, type Anchor, type Property } from '../lib/properties';
import { Compass } from '../lib/compass';
import { StepCounter } from '../lib/stepCounter';
import {
  mapRotationDeg,
  northUpRotationDeg,
  imageWrapTransform,
  stepDeltaImage,
  arrowAngleToTarget,
  imageFrameAngleToTarget
} from '../lib/transform';

const DEFAULT_PIXELS_PER_FOOT = 15;
const STRIDE_FEET = 2.2;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 4;
const DEFAULT_ZOOM = 1.8;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]!));
}

function resolveAsset(p: string): string {
  if (/^(https?:|data:|blob:)/.test(p)) return p;
  const base = import.meta.env.BASE_URL || '/';
  const path = p.replace(/^\//, '');
  return base.endsWith('/') ? base + path : base + '/' + path;
}

export function renderTour(root: HTMLElement, params: URLSearchParams): void {
  const slug = params.get('p');
  const anchorId = params.get('a');
  if (!slug || !anchorId) return showError(root, 'Missing property or anchor in the URL.');
  const property = getProperty(slug);
  if (!property) return showError(root, `Property "${slug}" not found.`);
  const anchor = property.anchors.find(a => a.id === anchorId);
  if (!anchor) return showError(root, `Anchor "${anchorId}" not found in ${property.name}.`);
  setupTour(root, property, anchor);
}

function showError(root: HTMLElement, msg: string): void {
  root.innerHTML = `
    <div class="min-h-screen bg-parchment">
      <div class="pepper-bar"></div>
      <header class="header-bar"><h1 class="font-serif text-xl">Partners Wayfinder</h1></header>
      <div class="p-8 max-w-md">
        <h2 class="font-serif text-2xl mb-4">Something went wrong</h2>
        <p class="mb-6">${escapeHtml(msg)}</p>
        <a href="#/" class="btn-primary">Back to home</a>
      </div>
    </div>`;
}

function setupTour(root: HTMLElement, property: Property, anchor: Anchor): void {
  const ppf = property.pixelsPerFoot ?? DEFAULT_PIXELS_PER_FOOT;

  root.innerHTML = `
    <div class="map-viewport" id="viewport">
      <div class="map-stage" id="stage">
        <div class="map-image-wrap" id="image-wrap" style="width:${property.imageWidth}px; height:${property.imageHeight}px;">
          <img id="floorplan" src="${escapeHtml(resolveAsset(property.floorPlanImage))}" alt="${escapeHtml(property.name)}"
               width="${property.imageWidth}" height="${property.imageHeight}" draggable="false"
               style="width:${property.imageWidth}px; height:${property.imageHeight}px;" />
          <div class="anchor-dot-img-overlay" id="anchor-dots" style="width:${property.imageWidth}px; height:${property.imageHeight}px;"></div>
        </div>
      </div>
      <div class="facing-cone" id="cone" aria-hidden="true">
        <svg width="120" height="120" viewBox="0 0 120 120">
          <defs>
            <linearGradient id="coneGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2D75B2" stop-opacity="0.55"/>
              <stop offset="100%" stop-color="#2D75B2" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M 60 60 L 26 18 A 50 50 0 0 1 94 18 Z" fill="url(#coneGrad)"/>
        </svg>
      </div>
      <div class="you-marker"></div>
      <div class="north-indicator" id="north">
        <svg width="22" height="34" viewBox="0 0 22 34" aria-hidden="true">
          <polygon points="11,3 18,28 11,22 4,28" fill="#ec4325"/>
          <text x="11" y="33" text-anchor="middle" font-family="Georgia, serif" font-size="9" font-weight="bold" fill="#001C29">N</text>
        </svg>
      </div>
      <div class="dir-arrow hidden" id="dir-arrow" aria-hidden="true">
        <svg width="60" height="60" viewBox="0 0 60 60">
          <polygon points="30,4 50,52 30,42 10,52" fill="#cfaf6c" stroke="#001C29" stroke-width="2"/>
        </svg>
      </div>

      <div class="fixed top-3 left-3 z-40 bg-white/90 backdrop-blur rounded px-3 py-2 text-xs max-w-[60vw] shadow">
        <div class="font-serif font-bold text-midnight text-sm">${escapeHtml(property.name)}</div>
        <div class="text-midnight/70" id="status-line">at ${escapeHtml(anchor.label)}</div>
      </div>
      <div id="hud" class="fixed bottom-28 right-2 z-30 bg-black/65 text-white text-[10px] px-2 py-1 rounded font-mono leading-tight pointer-events-none">
        <div>H: <span id="hud-h">--</span>&deg;</div>
        <div>&Delta;: <span id="hud-d">--</span>&deg;</div>
        <div>steps: <span id="hud-s">0</span></div>
      </div>
      ${property.slug === 'preview' ? `
        <a href="#/admin" class="fixed top-3 right-20 z-40 bg-pepper text-white text-[11px] font-bold uppercase tracking-wide px-3 py-2 rounded shadow">&larr; Back to admin</a>
      ` : ''}

      <div class="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-steel">
        <div class="flex items-center justify-between px-3 pt-2 gap-2 flex-wrap">
          <div class="mode-segmented" id="mode-toggle">
            <button data-mode="heading" class="is-active">Follow me</button>
            <button data-mode="north">North up</button>
          </div>
          <a href="#/" class="px-3 py-2 rounded border border-midnight text-midnight text-[11px] font-bold uppercase tracking-wide">Exit</a>
          <button id="reanchor" class="px-3 py-2 rounded bg-pepper text-white text-[11px] font-bold uppercase tracking-wide">Re-anchor</button>
        </div>
        <div class="text-[10px] text-midnight/60 px-3 pt-2 uppercase tracking-wide font-bold">Walk to</div>
        <div class="flex overflow-x-auto gap-2 px-3 pb-3 pt-1" id="anchor-list"></div>
      </div>
    </div>

    <div id="cal-overlay" class="fixed inset-0 z-50 bg-midnight text-white flex flex-col items-center justify-center p-6 text-center">
      <div class="absolute top-0 left-0 right-0 pepper-bar"></div>
      <div class="text-pepper text-[11px] uppercase tracking-[0.3em] mb-3">Partners Wayfinder</div>
      <h2 class="font-serif text-3xl mb-4">Stand at the marker</h2>
      <p class="text-white/85 mb-1 max-w-sm leading-relaxed">Stand at the marker on the wall and face the QR code.</p>
      <p class="text-white/85 mb-8 max-w-sm leading-relaxed">Hold your phone flat in front of you.</p>
      <button id="cal-btn" class="btn-primary text-base px-8 py-4">Calibrate compass</button>
      <p id="cal-status" class="text-white/60 text-xs mt-6 max-w-sm min-h-[1.5rem]"></p>
      <div class="text-white/40 text-xs mt-10 max-w-sm">
        ${escapeHtml(property.name)} &middot; ${escapeHtml(anchor.label)}
      </div>
    </div>
  `;

  const dots = document.getElementById('anchor-dots')!;
  dots.innerHTML = property.anchors.map(a => `
    <div class="dot ${a.id === anchor.id ? 'is-current' : ''}" style="left:${a.x}px; top:${a.y}px;">
      <div class="dot-label">${escapeHtml(a.label)}</div>
    </div>
  `).join('');

  const anchorList = document.getElementById('anchor-list')!;
  const others = property.anchors.filter(a => a.id !== anchor.id);
  if (others.length === 0) {
    anchorList.innerHTML = `<div class="text-xs text-midnight/50 py-2">No other anchors yet.</div>`;
  } else {
    anchorList.innerHTML = others.map(a => `
      <button class="anchor-chip" data-id="${escapeHtml(a.id)}">${escapeHtml(a.label)}</button>
    `).join('');
  }

  const stage = document.getElementById('stage') as HTMLElement;
  const imageWrap = document.getElementById('image-wrap') as HTMLElement;
  const northEl = document.getElementById('north') as HTMLElement;
  const cone = document.getElementById('cone') as HTMLElement;
  const modeToggle = document.getElementById('mode-toggle') as HTMLElement;
  const hudH = document.getElementById('hud-h') as HTMLElement;
  const hudD = document.getElementById('hud-d') as HTMLElement;
  const hudS = document.getElementById('hud-s') as HTMLElement;
  const reanchorBtn = document.getElementById('reanchor') as HTMLButtonElement;
  const calOverlay = document.getElementById('cal-overlay') as HTMLElement;
  const calBtn = document.getElementById('cal-btn') as HTMLButtonElement;
  const calStatus = document.getElementById('cal-status') as HTMLElement;
  const dirArrow = document.getElementById('dir-arrow') as HTMLElement;
  const statusLine = document.getElementById('status-line') as HTMLElement;
  const viewport = document.getElementById('viewport') as HTMLElement;

  let posX = anchor.x;
  let posY = anchor.y;
  let anchorHeading = 0;
  let hasAnchorHeading = false;
  let mode: 'heading' | 'north' = 'heading';
  let zoom = DEFAULT_ZOOM;
  let selectedTarget: Anchor | null = null;
  let stepCount = 0;

  const compass = new Compass();
  const steps = new StepCounter();

  function applyImageTransform(): void {
    imageWrap.style.transform = imageWrapTransform(zoom, posX, posY);
  }

  function applyStageRotation(): void {
    const heading = compass.current();
    const facing = anchor.facingDeg ?? 0;
    let rot: number;
    if (mode === 'north') {
      rot = northUpRotationDeg(property.northRotationDeg);
    } else if (hasAnchorHeading) {
      rot = mapRotationDeg(heading, anchorHeading, facing);
    } else {
      rot = 0;
    }
    stage.style.transform = `rotate(${rot}deg)`;
    // North indicator: shows where real-north is on screen. Image-up's
    // screen-direction after rotation R is R; real-north is at image-direction
    // (-NRD), so its screen-direction is (R - NRD).
    northEl.style.transform = `rotate(${rot - property.northRotationDeg}deg)`;

    // Facing cone shows the user's real facing direction in screen-space.
    // In heading-up mode that's always up (rotation 0). In north-up mode it
    // rotates to show heading on a fixed plan.
    let coneRot = 0;
    if (mode === 'north' && hasAnchorHeading) {
      coneRot = property.northRotationDeg + facing + (heading - anchorHeading);
    }
    cone.style.transform = `rotate(${coneRot}deg)`;

    updateDirArrow();
  }

  function updateDirArrow(): void {
    if (!selectedTarget) {
      dirArrow.classList.add('hidden');
      return;
    }
    dirArrow.classList.remove('hidden');
    let renderAngle: number;
    if (mode === 'north') {
      renderAngle = imageFrameAngleToTarget(posX, posY, selectedTarget.x, selectedTarget.y, property.northRotationDeg);
    } else {
      renderAngle = arrowAngleToTarget(
        posX, posY, selectedTarget.x, selectedTarget.y,
        compass.current(), anchorHeading, anchor.facingDeg ?? 0
      );
    }
    dirArrow.style.transform = `rotate(${renderAngle}deg)`;
  }

  let pendingRaf = false;
  function scheduleRotationUpdate(): void {
    if (pendingRaf) return;
    pendingRaf = true;
    requestAnimationFrame(() => {
      pendingRaf = false;
      applyStageRotation();
    });
  }

  compass.on(() => {
    scheduleRotationUpdate();
    const h = compass.current();
    hudH.textContent = h.toFixed(0);
    hudD.textContent = hasAnchorHeading ? (((h - anchorHeading + 540) % 360 - 180)).toFixed(0) : '--';
  });

  steps.on(() => {
    if (!hasAnchorHeading) {
      stepCount++;
      hudS.textContent = String(stepCount);
      return;
    }
    const stride = STRIDE_FEET * ppf;
    const d = stepDeltaImage(compass.current(), anchorHeading, stride, anchor.facingDeg ?? 0);
    posX += d.x;
    posY += d.y;
    stepCount++;
    hudS.textContent = String(stepCount);
    if (selectedTarget) {
      const dx = selectedTarget.x - posX;
      const dy = selectedTarget.y - posY;
      const distFt = Math.hypot(dx, dy) / ppf;
      statusLine.textContent = `${stepCount} steps · ${distFt.toFixed(0)} ft to ${selectedTarget.label}`;
    } else {
      statusLine.textContent = `${stepCount} steps from ${anchor.label}`;
    }
    applyImageTransform();
    scheduleRotationUpdate();
  });

  modeToggle.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-mode]') as HTMLButtonElement | null;
    if (!btn) return;
    const next = btn.dataset.mode === 'north' ? 'north' : 'heading';
    if (next === mode) return;
    mode = next;
    modeToggle.querySelectorAll('button[data-mode]').forEach(el => {
      el.classList.toggle('is-active', (el as HTMLElement).dataset.mode === mode);
    });
    applyStageRotation();
  });

  reanchorBtn.addEventListener('click', () => {
    if (!compass.state.hasReading) {
      flashToast('No compass reading yet.');
      return;
    }
    anchorHeading = compass.current();
    hasAnchorHeading = true;
    posX = anchor.x;
    posY = anchor.y;
    stepCount = 0;
    statusLine.textContent = `Re-anchored at ${anchor.label}`;
    applyImageTransform();
    applyStageRotation();
    flashToast('Re-anchored.');
  });

  anchorList.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('.anchor-chip') as HTMLElement | null;
    if (!btn) return;
    const id = btn.dataset.id;
    const a = property.anchors.find(x => x.id === id);
    if (!a) return;
    if (selectedTarget && selectedTarget.id === a.id) {
      selectedTarget = null;
      btn.classList.remove('is-active');
      statusLine.textContent = stepCount > 0 ? `${stepCount} steps from ${anchor.label}` : `at ${anchor.label}`;
    } else {
      selectedTarget = a;
      anchorList.querySelectorAll('.anchor-chip').forEach(el => el.classList.remove('is-active'));
      btn.classList.add('is-active');
      statusLine.textContent = `Walk to ${a.label}`;
    }
    applyStageRotation();
  });

  setupPinchZoom(viewport, () => zoom, (z) => { zoom = z; applyImageTransform(); });

  let calNudge1: ReturnType<typeof setTimeout> | null = null;
  let calNudge2: ReturnType<typeof setTimeout> | null = null;
  calBtn.addEventListener('click', async () => {
    calBtn.disabled = true;
    calStatus.textContent = 'Requesting motion access...';
    const orientPerm = await compass.requestPermission();
    if (orientPerm === 'denied') {
      calStatus.textContent = 'Motion access denied. Enable in iOS Settings > Safari > Motion & Orientation Access, then reload.';
      return;
    }
    if (orientPerm === 'unsupported') {
      calStatus.textContent = 'This device has no compass. Showing static plan.';
      setTimeout(() => hideCalOverlay(true), 1000);
      return;
    }
    await steps.requestPermission();
    compass.start();
    steps.start();
    calStatus.textContent = 'Hold the phone flat, facing the wall. Move slightly to wake the compass...';

    // Auto-anchor on first heading reading. This is more robust than a fixed
    // 4-second timeout: we just keep waiting for the compass to wake up.
    let armed = true;
    const off = compass.on(() => {
      if (!armed) return;
      armed = false;
      anchorHeading = compass.current();
      hasAnchorHeading = true;
      if (calNudge1) clearTimeout(calNudge1);
      if (calNudge2) clearTimeout(calNudge2);
      const ext = compass.state.absolute ? '' : ' (relative; may drift indoors)';
      calStatus.textContent = `Calibrated at ${anchorHeading.toFixed(0)} deg${ext}.`;
      setTimeout(() => { hideCalOverlay(false); off(); }, 350);
    });

    calNudge1 = setTimeout(() => {
      if (!hasAnchorHeading) {
        calStatus.textContent = 'Still waiting for compass. Try moving the phone in a small figure-8.';
      }
    }, 2500);
    calNudge2 = setTimeout(() => {
      if (!hasAnchorHeading) {
        calStatus.textContent = 'Compass not responding. Tap Calibrate again, or check that motion access is allowed in iOS Safari settings.';
        calBtn.disabled = false;
        calBtn.textContent = 'Try again';
      }
    }, 6500);
  });

  function hideCalOverlay(motionDenied: boolean): void {
    calOverlay.style.display = 'none';
    if (motionDenied) flashToast('Motion access unavailable. Plan will not rotate as you turn.');
    applyStageRotation();
  }

  applyImageTransform();
  applyStageRotation();
}

async function waitForReading(c: Compass, timeoutMs: number): Promise<void> {
  const start = performance.now();
  return new Promise((resolve) => {
    const tick = () => {
      if (c.state.hasReading) return resolve();
      if (performance.now() - start > timeoutMs) return resolve();
      requestAnimationFrame(tick);
    };
    tick();
  });
}

function setupPinchZoom(
  target: HTMLElement,
  getZoom: () => number,
  setZoom: (z: number) => void
): void {
  let startDist = 0;
  let startZoom = 1;
  let active = false;

  const dist = (t: TouchList) => {
    const a = t[0], b = t[1];
    const dx = a.clientX - b.clientX, dy = a.clientY - b.clientY;
    return Math.hypot(dx, dy);
  };

  target.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      startDist = dist(e.touches);
      startZoom = getZoom();
      active = true;
      e.preventDefault();
    }
  }, { passive: false });

  target.addEventListener('touchmove', (e) => {
    if (active && e.touches.length === 2) {
      const d = dist(e.touches);
      if (startDist === 0) return;
      const ratio = d / startDist;
      const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, startZoom * ratio));
      setZoom(z);
      e.preventDefault();
    }
  }, { passive: false });

  target.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) active = false;
  });

  target.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.002;
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, getZoom() * (1 + delta)));
    setZoom(z);
  }, { passive: false });
}

function flashToast(msg: string): void {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}
