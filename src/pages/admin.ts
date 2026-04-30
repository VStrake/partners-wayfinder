// TODO: add password auth before exposing this page in production.
import QRCode from 'qrcode';
import { savePreviewProperty, type Property, type Anchor } from '../lib/properties';

const DRAFT_KEY = 'wayfinder:admin-draft';
const DRAFT_IMAGE_KEY = 'wayfinder:admin-draft-image';

interface AnchorDraft {
  id: string;
  label: string;
  x: number;
  y: number;
  facingDeg?: number;
}

interface PropertyDraft {
  slug: string;
  name: string;
  address: string;
  northRotationDeg: number;
  pixelsPerFoot: number;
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
      <header class="header-bar flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <a href="#/" class="bg-white text-midnight px-3 py-1.5 rounded text-[11px] font-bold uppercase tracking-wide whitespace-nowrap">&larr; Home</a>
          <h1 class="font-serif text-lg sm:text-xl truncate">Partners Wayfinder &middot; Admin</h1>
        </div>
        <button id="reset-btn" class="text-white/80 text-[11px] underline whitespace-nowrap">Start over</button>
      </header>

      <div class="max-w-5xl mx-auto p-4 sm:p-6">
        <h2 class="font-serif text-2xl mb-1">Configure a property</h2>
        <p class="text-xs text-midnight/70 mb-5">
          Fill in the details, upload a floor plan (image or PDF), place anchors, and download the
          property JSON plus a printable QR sheet.
        </p>

        <section class="bg-white border border-steel rounded p-4 mb-5">
          <h3 class="font-serif text-lg mb-3">1. Property details</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Name</span>
              <input id="f-name" type="text" placeholder="San Felipe Plaza, Suite 1525" class="border border-steel rounded px-3 py-2"/>
            </label>
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Slug (URL safe id)</span>
              <input id="f-slug" type="text" placeholder="sf-plaza-1525" class="border border-steel rounded px-3 py-2"/>
            </label>
            <label class="flex flex-col sm:col-span-2">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Address</span>
              <input id="f-address" type="text" placeholder="5847 San Felipe St, Houston TX" class="border border-steel rounded px-3 py-2"/>
            </label>
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">North rotation (degrees)</span>
              <input id="f-nrd" type="number" value="0" class="border border-steel rounded px-3 py-2"/>
              <span class="text-[11px] text-midnight/60 mt-1">If the &larr;N indicator on your plan points left, set 90. If it points down, set 180.</span>
            </label>
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Pixels per foot</span>
              <input id="f-ppf" type="number" value="15" class="border border-steel rounded px-3 py-2"/>
              <span class="text-[11px] text-midnight/60 mt-1">If the suite is 80 ft wide and the image is 1200 px wide, that's 15 px / ft.</span>
            </label>
          </div>
        </section>

        <section class="bg-white border border-steel rounded p-4 mb-5">
          <h3 class="font-serif text-lg mb-3">2. Floor plan</h3>
          <input id="f-image" type="file" accept="image/svg+xml,image/png,image/jpeg,application/pdf,.pdf,.png,.jpg,.jpeg,.svg" class="block mb-3 text-sm w-full"/>
          <div id="upload-status" class="text-[12px] text-midnight/80 mb-2 min-h-[1.25rem]"></div>
          <div class="text-[11px] text-midnight/60">
            PDFs (page 1 only), SVGs, PNGs, and JPGs are accepted. PDFs are auto-converted to PNG.
            Save the final image at <code class="bg-stone px-1 rounded">/public/floorplans/{slug}.png</code>
            (path stored in the JSON: <code class="bg-stone px-1 rounded">/floorplans/{slug}.png</code>).
          </div>
        </section>

        <section id="anchor-section" class="bg-white border border-steel rounded p-4 mb-5 hidden">
          <h3 class="font-serif text-lg mb-3">3. Place anchors</h3>
          <p class="text-xs text-midnight/70 mb-3">
            Tap the plan to drop an anchor. Drag dots to reposition. Tap a dot to rename or delete.
            For each anchor, set the <strong>facing direction</strong> in degrees clockwise from
            image-up &mdash; this is the direction the prospect will face when they stand at the
            marker on the wall and look at the QR code.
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
          <h3 class="font-serif text-lg mb-3">4. Preview &amp; export</h3>
          <p class="text-xs text-midnight/70 mb-3">
            <strong>Preview tour</strong> opens the prospect view of this floor plan in your
            browser without committing anything. Use it to sanity-check anchors before printing
            QR codes.
          </p>
          <div class="flex flex-wrap gap-2 mb-4">
            <button id="preview-tour" class="btn-primary" style="background:#2D75B2; color:#fff;">Preview tour &rarr;</button>
            <button id="export-json" class="btn-primary">Download property JSON</button>
            <button id="export-image" class="btn-primary">Download converted image</button>
            <button id="export-print" class="btn-primary">Print QR sheet</button>
          </div>
          <div id="qr-grid" class="grid grid-cols-2 sm:grid-cols-3 gap-4"></div>
        </section>
      </div>
    </div>
  `;

  const fName    = document.getElementById('f-name')    as HTMLInputElement;
  const fSlug    = document.getElementById('f-slug')    as HTMLInputElement;
  const fAddress = document.getElementById('f-address') as HTMLInputElement;
  const fNrd     = document.getElementById('f-nrd')     as HTMLInputElement;
  const fPpf     = document.getElementById('f-ppf')     as HTMLInputElement;
  const fImage   = document.getElementById('f-image')   as HTMLInputElement;

  const uploadStatus  = document.getElementById('upload-status')  as HTMLElement;
  const anchorSection = document.getElementById('anchor-section') as HTMLElement;
  const canvasImg     = document.getElementById('canvas-img')     as HTMLImageElement;
  const canvasWrap    = document.getElementById('canvas-wrap')    as HTMLElement;
  const canvasDots    = document.getElementById('canvas-dots')    as HTMLElement;
  const anchorCount   = document.getElementById('anchor-count')   as HTMLElement;

  const qrSection      = document.getElementById('qr-section')   as HTMLElement;
  const qrGrid         = document.getElementById('qr-grid')      as HTMLElement;
  const previewBtn     = document.getElementById('preview-tour') as HTMLButtonElement;
  const exportJsonBtn  = document.getElementById('export-json')  as HTMLButtonElement;
  const exportImageBtn = document.getElementById('export-image') as HTMLButtonElement;
  const exportPrintBtn = document.getElementById('export-print') as HTMLButtonElement;
  const resetBtn       = document.getElementById('reset-btn')    as HTMLButtonElement;

  const draft: PropertyDraft = {
    slug: '',
    name: '',
    address: '',
    northRotationDeg: 0,
    pixelsPerFoot: 15,
    imageWidth: 0,
    imageHeight: 0,
    imageExt: 'png',
    anchors: []
  };

  // The converted image (always PNG dataUrl) for download / preview.
  let convertedImageDataUrl = '';

  fName.addEventListener('input', () => {
    draft.name = fName.value;
    if (!fSlug.value || fSlug.dataset.auto === '1') {
      fSlug.value = slugify(fName.value);
      fSlug.dataset.auto = '1';
    }
    draft.slug = fSlug.value;
    renderQrSection();
  });
  fSlug.addEventListener('input', () => {
    fSlug.dataset.auto = '';
    draft.slug = slugify(fSlug.value);
    fSlug.value = draft.slug;
    renderQrSection();
  });
  fAddress.addEventListener('input', () => { draft.address = fAddress.value; });
  fNrd.addEventListener('input', () => { draft.northRotationDeg = Number(fNrd.value) || 0; });
  fPpf.addEventListener('input', () => { draft.pixelsPerFoot = Math.max(1, Number(fPpf.value) || 15); });

  resetBtn.addEventListener('click', () => {
    if (!confirm('Start over? You will lose any unsaved anchors and form values.')) return;
    sessionStorage.removeItem(DRAFT_KEY);
    sessionStorage.removeItem(DRAFT_IMAGE_KEY);
    location.hash = '#/admin';
    location.reload();
  });

  fImage.addEventListener('change', async () => {
    const file = fImage.files?.[0];
    if (!file) return;
    uploadStatus.textContent = `Loading "${file.name}"...`;
    uploadStatus.style.color = '#001C29';

    try {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      let dataUrl: string;
      let width: number;
      let height: number;

      if (isPdf) {
        uploadStatus.textContent = 'Converting PDF (page 1) to image...';
        const result = await pdfFirstPageToPng(file);
        dataUrl = result.dataUrl;
        width = result.width;
        height = result.height;
        draft.imageExt = 'png';
      } else {
        const result = await imageFileToDataUrl(file);
        dataUrl = result.dataUrl;
        width = result.width;
        height = result.height;
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.svg')) draft.imageExt = 'svg';
        else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) draft.imageExt = 'jpg';
        else draft.imageExt = 'png';
      }

      draft.imageWidth = width;
      draft.imageHeight = height;
      convertedImageDataUrl = dataUrl;

      canvasImg.src = dataUrl;
      anchorSection.classList.remove('hidden');
      uploadStatus.textContent = `Loaded ${width} x ${height} px. Tap on the plan to drop anchors.`;
      uploadStatus.style.color = '#2D75B2';
      renderQrSection();
      saveDraft();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      uploadStatus.textContent = `Could not load this file: ${msg}`;
      uploadStatus.style.color = '#ec4325';
    }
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
      const top  = (a.y / draft.imageHeight) * 100;
      const facing = a.facingDeg ?? 0;
      return `
        <div class="placement" data-i="${i}" style="left:${left}%; top:${top}%;" title="${escapeHtml(a.label)}">
          <div class="placement-label">${escapeHtml(a.label)} &middot; faces ${facing}&deg;</div>
          <div class="placement-arrow" style="transform: rotate(${facing}deg);">&uarr;</div>
        </div>
      `;
    }).join('');
    anchorCount.textContent = String(draft.anchors.length);
    renderQrSection();
    saveDraft();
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
      promptNewAnchor(x, y).then((created) => {
        if (!created) return;
        const id = uniqueAnchorId(slugify(created.label));
        draft.anchors.push({ id, label: created.label, x, y, facingDeg: created.facingDeg });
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
      const action = await promptAnchorEdit(a.label, a.facingDeg ?? 0);
      if (action.kind === 'rename') {
        a.label = action.label;
        a.facingDeg = action.facingDeg;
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
      pixelsPerFoot: draft.pixelsPerFoot,
      anchors: draft.anchors.map(a => ({
        id: a.id,
        label: a.label,
        x: a.x,
        y: a.y,
        ...(a.facingDeg ? { facingDeg: a.facingDeg } : {})
      }))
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

  exportImageBtn.addEventListener('click', () => {
    if (!convertedImageDataUrl || !draft.slug) {
      alert('Upload a floor plan and set a slug first.');
      return;
    }
    const a = document.createElement('a');
    a.href = convertedImageDataUrl;
    a.download = `${draft.slug}.${draft.imageExt}`;
    a.click();
  });

  exportPrintBtn.addEventListener('click', () => openPrintWindow(draft));

  previewBtn.addEventListener('click', () => {
    if (!draft.slug || draft.anchors.length === 0 || !convertedImageDataUrl) {
      alert('Place at least one anchor first.');
      return;
    }
    const property: Property = {
      slug: 'preview',
      name: draft.name || 'Preview',
      address: draft.address,
      floorPlanImage: 'preview',
      imageWidth: draft.imageWidth,
      imageHeight: draft.imageHeight,
      northRotationDeg: draft.northRotationDeg,
      pixelsPerFoot: draft.pixelsPerFoot,
      anchors: draft.anchors.map(a => ({
        id: a.id, label: a.label, x: a.x, y: a.y,
        ...(a.facingDeg ? { facingDeg: a.facingDeg } : {})
      })) as Anchor[]
    };
    try {
      savePreviewProperty(property, convertedImageDataUrl);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      return;
    }
    saveDraft();
    const firstAnchor = draft.anchors[0];
    location.hash = `#/tour?p=preview&a=${encodeURIComponent(firstAnchor.id)}`;
  });

  // ---- Draft persistence (so "Back to admin" from preview restores state) ----

  function saveDraft(): void {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      if (convertedImageDataUrl) {
        sessionStorage.setItem(DRAFT_IMAGE_KEY, convertedImageDataUrl);
      }
    } catch {
      // Storage full; preview/restore best-effort.
    }
  }

  function restoreDraft(): boolean {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      const img = sessionStorage.getItem(DRAFT_IMAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as PropertyDraft;
      Object.assign(draft, parsed);
      fName.value    = draft.name;
      fSlug.value    = draft.slug;
      fAddress.value = draft.address;
      fNrd.value     = String(draft.northRotationDeg);
      fPpf.value     = String(draft.pixelsPerFoot);
      if (img) {
        convertedImageDataUrl = img;
        canvasImg.src = img;
        anchorSection.classList.remove('hidden');
        uploadStatus.textContent = `Restored ${draft.imageWidth} x ${draft.imageHeight} px from your last session.`;
        uploadStatus.style.color = '#2D75B2';
      }
      renderDots();
      return true;
    } catch {
      return false;
    }
  }

  // Persist on every meaningful change.
  for (const el of [fName, fSlug, fAddress, fNrd, fPpf]) {
    el.addEventListener('input', saveDraft);
  }

  // Restore on mount.
  restoreDraft();
}

interface NewAnchorResult { label: string; facingDeg: number; }

function promptNewAnchor(x: number, y: number): Promise<NewAnchorResult | null> {
  const labelRaw = window.prompt(`Label this anchor at (${x}, ${y}):`, '');
  if (labelRaw == null) return Promise.resolve(null);
  const label = labelRaw.trim();
  if (!label) return Promise.resolve(null);
  const facingRaw = window.prompt(
    `Facing direction in degrees CW from image-up (0=up, 90=right, 180=down, 270=left). This is the direction the prospect faces when standing at the marker looking at the QR.`,
    '0'
  );
  if (facingRaw == null) return Promise.resolve(null);
  const facingDeg = ((Number(facingRaw) || 0) % 360 + 360) % 360;
  return Promise.resolve({ label, facingDeg });
}

interface AnchorEditAction {
  kind: 'rename' | 'delete' | 'cancel';
  label: string;
  facingDeg: number;
}

function promptAnchorEdit(currentLabel: string, currentFacing: number): Promise<AnchorEditAction> {
  const v = window.prompt(`Edit label (clear and OK to delete; cancel to keep):`, currentLabel);
  if (v == null) return Promise.resolve({ kind: 'cancel', label: currentLabel, facingDeg: currentFacing });
  const label = v.trim();
  if (!label) return Promise.resolve({ kind: 'delete', label: '', facingDeg: 0 });
  const f = window.prompt(`Facing direction in degrees (0=image-up, 90=right, 180=down, 270=left):`, String(currentFacing));
  if (f == null) return Promise.resolve({ kind: 'cancel', label: currentLabel, facingDeg: currentFacing });
  const facingDeg = ((Number(f) || 0) % 360 + 360) % 360;
  return Promise.resolve({ kind: 'rename', label, facingDeg });
}

interface LoadResult { dataUrl: string; width: number; height: number; }

function imageFileToDataUrl(file: File): Promise<LoadResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error('File loaded but could not be decoded as an image.'));
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function pdfFirstPageToPng(file: File): Promise<LoadResult> {
  const pdfjs = await import('pdfjs-dist');
  const workerMod = await import('pdfjs-dist/build/pdf.worker.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;

  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buf }).promise;
  const page = await pdf.getPage(1);

  // Render at ~200 dpi equivalent for crisp anchors. Cap dimensions so iOS
  // doesn't choke on giant canvases.
  const baseViewport = page.getViewport({ scale: 1 });
  const targetWidth = Math.min(2400, Math.max(1200, baseViewport.width * 2));
  const scale = targetWidth / baseViewport.width;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width  = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create canvas context.');
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height
  };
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
