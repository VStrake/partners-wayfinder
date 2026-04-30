// TODO: add password auth before exposing this page in production.
import QRCode from 'qrcode';

interface AnchorDraft {
  id: string;
  label: string;
  x: number;
  y: number;
}

interface PropertyDraft {
  slug: string;
  name: string;
  address: string;
  northRotationDeg: number;
  pixelsPerMeter: number;
  imageWidth: number;
  imageHeight: number;
  imageExt: string;
  anchors: AnchorDraft[];
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]!));
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'anchor';
}

export function renderAdmin(root: HTMLElement, _params?: URLSearchParams): void {
  void _params;
  root.innerHTML = `
    <div class="min-h-screen bg-parchment">
      <div class="pepper-bar"></div>
      <header class="header-bar flex items-center justify-between">
        <h1 class="font-serif text-xl">Partners Wayfinder &middot; Admin</h1>
        <a href="#/" class="text-white/80 text-xs underline">Home</a>
      </header>

      <div class="max-w-5xl mx-auto p-4 sm:p-6">
        <h2 class="font-serif text-2xl mb-1">Configure a property</h2>
        <p class="text-xs text-midnight/70 mb-5">
          Fill in the details, upload a floor plan, place anchors, and download the
          property JSON plus a printable QR sheet.
        </p>

        <section class="bg-white border border-steel rounded p-4 mb-5">
          <h3 class="font-serif text-lg mb-3">1. Property details</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Name</span>
              <input id="f-name" type="text" placeholder="Demo Suite, Floor 22" class="border border-steel rounded px-3 py-2"/>
            </label>
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Slug (URL safe id)</span>
              <input id="f-slug" type="text" placeholder="demo-suite" class="border border-steel rounded px-3 py-2"/>
            </label>
            <label class="flex flex-col sm:col-span-2">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Address</span>
              <input id="f-address" type="text" placeholder="1234 Main St, Houston TX" class="border border-steel rounded px-3 py-2"/>
            </label>
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">North rotation (degrees)</span>
              <input id="f-nrd" type="number" value="0" class="border border-steel rounded px-3 py-2"/>
              <span class="text-[11px] text-midnight/60 mt-1">If the top of the floor plan image points east, set 90.</span>
            </label>
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Pixels per meter</span>
              <input id="f-ppm" type="number" value="50" class="border border-steel rounded px-3 py-2"/>
              <span class="text-[11px] text-midnight/60 mt-1">Used by the step counter for stride length.</span>
            </label>
          </div>
        </section>

        <section class="bg-white border border-steel rounded p-4 mb-5">
          <h3 class="font-serif text-lg mb-3">2. Floor plan image</h3>
          <input id="f-image" type="file" accept="image/svg+xml,image/png,image/jpeg" class="block mb-3 text-sm"/>
          <div class="text-[11px] text-midnight/60">
            Save your final image at <code class="bg-stone px-1 rounded">/public/floorplans/{slug}.{ext}</code>.
            The path stored in the JSON will be <code class="bg-stone px-1 rounded">/floorplans/{slug}.{ext}</code>.
          </div>
        </section>

        <section id="anchor-section" class="bg-white border border-steel rounded p-4 mb-5 hidden">
          <h3 class="font-serif text-lg mb-3">3. Place anchors</h3>
          <p class="text-xs text-midnight/70 mb-3">
            Tap the plan to drop an anchor. Drag dots to reposition. Tap a dot to rename or delete.
          </p>
          <div class="overflow-auto -mx-2 px-2 pb-2">
            <div id="canvas-wrap" class="admin-canvas">
              <img id="canvas-img" alt="floor plan preview"/>
              <div id="canvas-dots" class="absolute inset-0"></div>
            </div>
          </div>
          <div class="text-[11px] text-midnight/60 mt-2">
            <span id="anchor-count">0</span> anchors placed
          </div>
        </section>

        <section id="qr-section" class="bg-white border border-steel rounded p-4 mb-5 hidden">
          <h3 class="font-serif text-lg mb-3">4. Export</h3>
          <div class="flex flex-wrap gap-2 mb-4">
            <button id="export-json" class="btn-primary">Download property JSON</button>
            <button id="export-print" class="btn-primary">Print QR sheet</button>
          </div>
          <div id="qr-grid" class="grid grid-cols-2 sm:grid-cols-3 gap-4"></div>
        </section>
      </div>
    </div>

    <div id="print-region" class="hidden"></div>
  `;

  const fName    = document.getElementById('f-name')    as HTMLInputElement;
  const fSlug    = document.getElementById('f-slug')    as HTMLInputElement;
  const fAddress = document.getElementById('f-address') as HTMLInputElement;
  const fNrd     = document.getElementById('f-nrd')     as HTMLInputElement;
  const fPpm     = document.getElementById('f-ppm')     as HTMLInputElement;
  const fImage   = document.getElementById('f-image')   as HTMLInputElement;

  const anchorSection = document.getElementById('anchor-section') as HTMLElement;
  const canvasImg     = document.getElementById('canvas-img')     as HTMLImageElement;
  const canvasWrap    = document.getElementById('canvas-wrap')    as HTMLElement;
  const canvasDots    = document.getElementById('canvas-dots')    as HTMLElement;
  const anchorCount   = document.getElementById('anchor-count')   as HTMLElement;

  const qrSection  = document.getElementById('qr-section')  as HTMLElement;
  const qrGrid     = document.getElementById('qr-grid')     as HTMLElement;
  const exportJsonBtn  = document.getElementById('export-json')  as HTMLButtonElement;
  const exportPrintBtn = document.getElementById('export-print') as HTMLButtonElement;

  const draft: PropertyDraft = {
    slug: '',
    name: '',
    address: '',
    northRotationDeg: 0,
    pixelsPerMeter: 50,
    imageWidth: 0,
    imageHeight: 0,
    imageExt: 'svg',
    anchors: []
  };

  fName.addEventListener('input', () => {
    draft.name = fName.value;
    if (!fSlug.value || fSlug.dataset.auto === '1') {
      fSlug.value = slugify(fName.value);
      fSlug.dataset.auto = '1';
    }
    draft.slug = fSlug.value;
  });
  fSlug.addEventListener('input', () => {
    fSlug.dataset.auto = '';
    draft.slug = slugify(fSlug.value);
    fSlug.value = draft.slug;
  });
  fAddress.addEventListener('input', () => { draft.address = fAddress.value; });
  fNrd.addEventListener('input', () => { draft.northRotationDeg = Number(fNrd.value) || 0; });
  fPpm.addEventListener('input', () => { draft.pixelsPerMeter = Math.max(1, Number(fPpm.value) || 50); });

  fImage.addEventListener('change', () => {
    const file = fImage.files?.[0];
    if (!file) return;
    const ext = (file.name.split('.').pop() || 'png').toLowerCase();
    draft.imageExt = ext === 'jpeg' ? 'jpg' : ext;

    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      canvasImg.src = url;
      canvasImg.onload = () => {
        draft.imageWidth = canvasImg.naturalWidth;
        draft.imageHeight = canvasImg.naturalHeight;
        anchorSection.classList.remove('hidden');
        renderQrSection();
      };
    };
    reader.readAsDataURL(file);
  });

  function imageCoordsFromEvent(e: MouseEvent | Touch): { x: number; y: number } {
    const rect = canvasImg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * draft.imageWidth;
    const py = ((e.clientY - rect.top) / rect.height) * draft.imageHeight;
    return { x: Math.round(px), y: Math.round(py) };
  }

  function renderDots(): void {
    canvasDots.innerHTML = draft.anchors.map((a, i) => {
      const left = (a.x / draft.imageWidth) * 100;
      const top = (a.y / draft.imageHeight) * 100;
      return `
        <div class="placement" data-i="${i}" style="left:${left}%; top:${top}%;" title="${escapeHtml(a.label)}">
          <div class="placement-label">${escapeHtml(a.label)}</div>
        </div>
      `;
    }).join('');
    anchorCount.textContent = String(draft.anchors.length);
    renderQrSection();
  }

  let dragIndex = -1;
  let dragMoved = false;

  canvasWrap.addEventListener('pointerdown', (e) => {
    const target = e.target as HTMLElement;
    const placement = target.closest('.placement') as HTMLElement | null;
    if (placement) {
      dragIndex = Number(placement.dataset.i);
      dragMoved = false;
      canvasWrap.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (target === canvasImg || target === canvasDots) {
      const { x, y } = imageCoordsFromEvent(e);
      promptAnchor(x, y).then((label) => {
        if (!label) return;
        const id = uniqueAnchorId(slugify(label));
        draft.anchors.push({ id, label, x, y });
        renderDots();
      });
    }
  });

  canvasWrap.addEventListener('pointermove', (e) => {
    if (dragIndex < 0) return;
    const { x, y } = imageCoordsFromEvent(e);
    draft.anchors[dragIndex].x = x;
    draft.anchors[dragIndex].y = y;
    dragMoved = true;
    renderDots();
  });

  canvasWrap.addEventListener('pointerup', async (e) => {
    if (dragIndex < 0) return;
    const wasIndex = dragIndex;
    dragIndex = -1;
    try { canvasWrap.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    if (!dragMoved) {
      const a = draft.anchors[wasIndex];
      const action = await promptAnchorEdit(a.label);
      if (action.kind === 'rename') {
        a.label = action.label;
        a.id = uniqueAnchorId(slugify(action.label), wasIndex);
        renderDots();
      } else if (action.kind === 'delete') {
        draft.anchors.splice(wasIndex, 1);
        renderDots();
      }
    }
  });

  function uniqueAnchorId(base: string, ignoreIndex = -1): string {
    let id = base;
    let n = 2;
    while (draft.anchors.some((a, i) => i !== ignoreIndex && a.id === id)) {
      id = `${base}-${n++}`;
    }
    return id;
  }

  function renderQrSection(): void {
    if (draft.anchors.length === 0 || !draft.slug) {
      qrSection.classList.add('hidden');
      qrGrid.innerHTML = '';
      return;
    }
    qrSection.classList.remove('hidden');
    const origin = location.origin;
    const basePath = location.pathname;
    qrGrid.innerHTML = '';
    for (const a of draft.anchors) {
      const url = `${origin}${basePath}#/tour?p=${encodeURIComponent(draft.slug)}&a=${encodeURIComponent(a.id)}`;
      const cell = document.createElement('div');
      cell.className = 'print-cell';
      cell.innerHTML = `
        <canvas data-url="${escapeHtml(url)}" width="240" height="240"></canvas>
        <div class="cell-label">${escapeHtml(a.label)}</div>
        <div class="cell-sub">${escapeHtml(url)}</div>
      `;
      qrGrid.appendChild(cell);
      const canvas = cell.querySelector('canvas') as HTMLCanvasElement;
      QRCode.toCanvas(canvas, url, { width: 240, margin: 1, errorCorrectionLevel: 'M' }).catch(() => {
        canvas.replaceWith(document.createTextNode('QR generation failed'));
      });
    }
  }

  exportJsonBtn.addEventListener('click', () => {
    if (!draft.slug || draft.anchors.length === 0) {
      alert('Set a slug and place at least one anchor first.');
      return;
    }
    const payload = {
      slug: draft.slug,
      name: draft.name || draft.slug,
      address: draft.address,
      floorPlanImage: `/floorplans/${draft.slug}.${draft.imageExt}`,
      imageWidth: draft.imageWidth,
      imageHeight: draft.imageHeight,
      northRotationDeg: draft.northRotationDeg,
      pixelsPerMeter: draft.pixelsPerMeter,
      anchors: draft.anchors.map(a => ({ id: a.id, label: a.label, x: a.x, y: a.y }))
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.slug}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  exportPrintBtn.addEventListener('click', () => openPrintWindow(draft));
}

interface AnchorEditAction {
  kind: 'rename' | 'delete' | 'cancel';
  label: string;
}

function promptAnchor(x: number, y: number): Promise<string | null> {
  const v = window.prompt(`Label this anchor at (${x}, ${y}):`, '');
  if (v == null) return Promise.resolve(null);
  const label = v.trim();
  if (!label) return Promise.resolve(null);
  return Promise.resolve(label);
}

function promptAnchorEdit(currentLabel: string): Promise<AnchorEditAction> {
  const v = window.prompt(
    `Edit label (clear and OK to delete; cancel to keep):`,
    currentLabel
  );
  if (v == null) return Promise.resolve({ kind: 'cancel', label: currentLabel });
  const label = v.trim();
  if (!label) return Promise.resolve({ kind: 'delete', label: '' });
  return Promise.resolve({ kind: 'rename', label });
}

async function openPrintWindow(draft: PropertyDraft): Promise<void> {
  if (draft.anchors.length === 0) {
    alert('Place at least one anchor first.');
    return;
  }
  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) {
    alert('Pop-up blocked. Allow pop-ups for this site to print the QR sheet.');
    return;
  }
  const origin = location.origin;
  const basePath = location.pathname;

  const cells = await Promise.all(draft.anchors.map(async (a) => {
    const url = `${origin}${basePath}#/tour?p=${encodeURIComponent(draft.slug)}&a=${encodeURIComponent(a.id)}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 360, margin: 1, errorCorrectionLevel: 'M' });
    return { url, dataUrl, label: a.label };
  }));

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(draft.name || draft.slug)} &middot; QR sheet</title>
  <style>
    body { font-family: Arial, system-ui, sans-serif; color: #001C29; background: #fff; margin: 0; padding: 24px; }
    h1 { font-family: Georgia, serif; margin: 0 0 4px; font-size: 22px; }
    .sub { font-size: 12px; color: rgba(0,28,41,0.7); margin-bottom: 18px; }
    .pepper { height: 4px; background: #ec4325; margin-bottom: 14px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
    .cell { break-inside: avoid; text-align: center; border: 1px dashed #bcd0df; padding: 14px 10px 10px; border-radius: 4px; }
    .cell img { width: 100%; height: auto; }
    .lbl { margin-top: 8px; font-family: Georgia, serif; font-size: 14px; font-weight: 700; }
    .url { font-size: 9px; color: rgba(0,28,41,0.6); word-break: break-all; }
    .toolbar { margin-bottom: 12px; }
    button { background: #cfaf6c; color: #001C29; border: 0; padding: 8px 14px; border-radius: 4px; font-weight: 700; text-transform: uppercase; cursor: pointer; }
    @media print { .toolbar { display: none; } body { padding: 12px; } }
  </style>
</head>
<body>
  <div class="pepper"></div>
  <h1>${escapeHtml(draft.name || draft.slug)}</h1>
  <div class="sub">${escapeHtml(draft.address)}</div>
  <div class="toolbar"><button onclick="window.print()">Print</button></div>
  <div class="grid">
    ${cells.map(c => `
      <div class="cell">
        <img src="${c.dataUrl}" alt="QR for ${escapeHtml(c.label)}"/>
        <div class="lbl">${escapeHtml(c.label)}</div>
        <div class="url">${escapeHtml(c.url)}</div>
      </div>
    `).join('')}
  </div>
</body>
</html>`);
  win.document.close();
}
