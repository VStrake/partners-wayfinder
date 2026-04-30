// TODO: add password auth before exposing this page in production.
import QRCode from 'qrcode';
import { savePreviewProperty, type Property, type Anchor } from '../lib/properties';

const DRAFT_KEY       = 'wayfinder:admin-draft';
const DRAFT_IMAGE_KEY = 'wayfinder:admin-draft-image';
const TOKEN_KEY       = 'wayfinder:gh-token';

interface AnchorDraft {
  id: string;
  label: string;
  x: number;
  y: number;
  facingDeg: number;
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
    .slice(0, 64) || 'property';
}

function repoOwnerAndName(): { owner: string; repo: string } | null {
  // GitHub Pages URL is https://{owner}.github.io/{repo}/
  const host = location.hostname;
  if (!host.endsWith('.github.io')) return null;
  const owner = host.replace('.github.io', '');
  const segments = location.pathname.split('/').filter(Boolean);
  const repo = segments[0];
  if (!owner || !repo) return null;
  return { owner, repo };
}

export function renderAdmin(root: HTMLElement, _params?: URLSearchParams): void {
  void _params;
  const repoCtx = repoOwnerAndName();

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

      <div class="max-w-3xl mx-auto p-4 sm:p-6">
        <h2 class="font-serif text-2xl mb-1">New property</h2>
        <p class="text-xs text-midnight/70 mb-5">
          Upload a floor plan, drop anchors where each QR code will go on the wall, then publish.
        </p>

        <section class="bg-white border border-steel rounded p-4 mb-4">
          <h3 class="font-serif text-lg mb-3">1. Upload floor plan</h3>
          <input id="f-image" type="file"
                 accept="image/svg+xml,image/png,image/jpeg,application/pdf,.pdf,.png,.jpg,.jpeg,.svg"
                 class="block mb-2 text-sm w-full"/>
          <div id="upload-status" class="text-[12px] text-midnight/80 min-h-[1.25rem]"></div>
          <div class="text-[11px] text-midnight/60 mt-1">PDFs auto-convert to PNG. Page 1 only.</div>
        </section>

        <section id="details-section" class="bg-white border border-steel rounded p-4 mb-4 hidden">
          <h3 class="font-serif text-lg mb-3">2. Property name</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Name</span>
              <input id="f-name" type="text" placeholder="San Felipe Plaza, Suite 1540" class="border border-steel rounded px-3 py-2"/>
            </label>
            <label class="flex flex-col">
              <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Address (optional)</span>
              <input id="f-address" type="text" placeholder="5847 San Felipe St, Houston TX" class="border border-steel rounded px-3 py-2"/>
            </label>
          </div>
          <details class="mt-4">
            <summary class="text-xs font-bold uppercase tracking-wide text-midnight/60 cursor-pointer">Advanced settings</summary>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm mt-3">
              <label class="flex flex-col">
                <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Slug</span>
                <input id="f-slug" type="text" class="border border-steel rounded px-3 py-2"/>
              </label>
              <label class="flex flex-col">
                <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Plan north (degrees)</span>
                <input id="f-nrd" type="number" value="0" class="border border-steel rounded px-3 py-2"/>
                <span class="text-[10px] text-midnight/60 mt-1">N points up: 0. Left: 90. Down: 180. Right: 270.</span>
              </label>
              <label class="flex flex-col">
                <span class="font-bold uppercase text-[10px] tracking-wide text-midnight/70 mb-1">Pixels per foot</span>
                <input id="f-ppf" type="number" value="15" class="border border-steel rounded px-3 py-2"/>
                <span class="text-[10px] text-midnight/60 mt-1">Image width / suite width in feet.</span>
              </label>
            </div>
          </details>
        </section>

        <section id="anchor-section" class="bg-white border border-steel rounded p-4 mb-4 hidden">
          <h3 class="font-serif text-lg mb-1">3. Place anchors</h3>
          <p class="text-xs text-midnight/70 mb-3">
            Tap the plan where each QR code will be on the wall. Tap an existing dot to edit or delete.
          </p>
          <div class="overflow-auto -mx-2 px-2 pb-2">
            <div id="canvas-wrap" class="admin-canvas">
              <img id="canvas-img" alt="floor plan preview"/>
              <div id="canvas-dots" class="absolute inset-0"></div>
            </div>
          </div>
          <div class="text-[11px] text-midnight/60 mt-2">
            <span id="anchor-count">0</span> anchor<span id="anchor-plural"></span> placed
          </div>
        </section>

        <section id="publish-section" class="bg-white border border-steel rounded p-4 mb-4 hidden">
          <h3 class="font-serif text-lg mb-3">4. Preview &amp; publish</h3>
          <div class="flex flex-wrap gap-2 mb-3">
            <button id="preview-tour" class="px-4 py-3 rounded text-[11px] font-bold uppercase tracking-wide bg-denim text-white" style="background:#2D75B2;">Preview tour &rarr;</button>
          </div>
          <button id="publish-btn" class="btn-publish">Publish &amp; print QR codes</button>
          <div id="publish-status"></div>
          <div id="published-view" class="hidden mt-4"></div>
          <details class="mt-4">
            <summary class="text-xs font-bold uppercase tracking-wide text-midnight/60 cursor-pointer">Power user: download files manually</summary>
            <div class="flex flex-wrap gap-2 mt-3">
              <button id="export-json" class="btn-primary">Download JSON</button>
              <button id="export-image" class="btn-primary">Download image</button>
              <button id="export-print" class="btn-primary">Print QR sheet</button>
            </div>
          </details>
        </section>
      </div>
    </div>

    <div id="modal-host" hidden class="modal"></div>
  `;

  const fName    = document.getElementById('f-name')    as HTMLInputElement;
  const fSlug    = document.getElementById('f-slug')    as HTMLInputElement;
  const fAddress = document.getElementById('f-address') as HTMLInputElement;
  const fNrd     = document.getElementById('f-nrd')     as HTMLInputElement;
  const fPpf     = document.getElementById('f-ppf')     as HTMLInputElement;
  const fImage   = document.getElementById('f-image')   as HTMLInputElement;

  const uploadStatus  = document.getElementById('upload-status')  as HTMLElement;
  const detailsSection= document.getElementById('details-section')as HTMLElement;
  const anchorSection = document.getElementById('anchor-section') as HTMLElement;
  const canvasImg     = document.getElementById('canvas-img')     as HTMLImageElement;
  const canvasWrap    = document.getElementById('canvas-wrap')    as HTMLElement;
  const canvasDots    = document.getElementById('canvas-dots')    as HTMLElement;
  const anchorCount   = document.getElementById('anchor-count')   as HTMLElement;
  const anchorPlural  = document.getElementById('anchor-plural')  as HTMLElement;

  const publishSection = document.getElementById('publish-section') as HTMLElement;
  const publishBtn     = document.getElementById('publish-btn')     as HTMLButtonElement;
  const publishStatus  = document.getElementById('publish-status')  as HTMLElement;
  const publishedView  = document.getElementById('published-view')  as HTMLElement;
  const previewBtn     = document.getElementById('preview-tour')    as HTMLButtonElement;
  const exportJsonBtn  = document.getElementById('export-json')     as HTMLButtonElement;
  const exportImageBtn = document.getElementById('export-image')    as HTMLButtonElement;
  const exportPrintBtn = document.getElementById('export-print')    as HTMLButtonElement;
  const resetBtn       = document.getElementById('reset-btn')       as HTMLButtonElement;
  const modalHost      = document.getElementById('modal-host')      as HTMLElement;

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
  let convertedImageDataUrl = '';

  // ---- form bindings ----
  fName.addEventListener('input', () => {
    draft.name = fName.value;
    if (!fSlug.value || fSlug.dataset.auto === '1') {
      fSlug.value = slugify(fName.value);
      fSlug.dataset.auto = '1';
      draft.slug = fSlug.value;
    }
    saveDraft();
    renderPublishVisibility();
  });
  fSlug.addEventListener('input', () => {
    fSlug.dataset.auto = '';
    draft.slug = slugify(fSlug.value);
    fSlug.value = draft.slug;
    saveDraft();
  });
  fAddress.addEventListener('input', () => { draft.address = fAddress.value; saveDraft(); });
  fNrd.addEventListener('input', () => { draft.northRotationDeg = Number(fNrd.value) || 0; saveDraft(); });
  fPpf.addEventListener('input', () => { draft.pixelsPerFoot = Math.max(1, Number(fPpf.value) || 15); saveDraft(); });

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
      let result: LoadResult;
      if (isPdf) {
        uploadStatus.textContent = 'Converting PDF (page 1) to image...';
        result = await pdfFirstPageToPng(file);
        draft.imageExt = 'png';
      } else {
        result = await imageFileToDataUrl(file);
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.svg')) draft.imageExt = 'svg';
        else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) draft.imageExt = 'jpg';
        else draft.imageExt = 'png';
      }

      draft.imageWidth = result.width;
      draft.imageHeight = result.height;
      convertedImageDataUrl = result.dataUrl;

      // Auto-fill name and slug from filename if empty.
      if (!fName.value) {
        const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        fName.value = base.charAt(0).toUpperCase() + base.slice(1);
        draft.name = fName.value;
      }
      if (!fSlug.value || fSlug.dataset.auto === '1') {
        fSlug.value = slugify(fName.value || 'property');
        fSlug.dataset.auto = '1';
        draft.slug = fSlug.value;
      }

      canvasImg.src = result.dataUrl;
      detailsSection.classList.remove('hidden');
      anchorSection.classList.remove('hidden');
      uploadStatus.innerHTML = `<span style="color:#2D75B2;">Loaded ${result.width} x ${result.height} px.</span> Tap on the plan below to drop anchors.`;
      renderPublishVisibility();
      saveDraft();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      uploadStatus.textContent = `Could not load this file: ${msg}`;
      uploadStatus.style.color = '#ec4325';
    }
  });

  // ---- canvas / anchor placement ----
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
      return `
        <div class="placement" data-i="${i}" style="left:${left}%; top:${top}%;" title="${escapeHtml(a.label)}">
          <div class="placement-label">${escapeHtml(a.label)}</div>
          <div class="placement-arrow" style="transform: rotate(${a.facingDeg}deg);">&uarr;</div>
        </div>
      `;
    }).join('');
    anchorCount.textContent = String(draft.anchors.length);
    anchorPlural.textContent = draft.anchors.length === 1 ? '' : 's';
    renderPublishVisibility();
    saveDraft();
  }

  function renderPublishVisibility(): void {
    const ready = !!convertedImageDataUrl && draft.anchors.length > 0 && !!draft.slug;
    publishSection.classList.toggle('hidden', !ready);
    publishBtn.disabled = !ready;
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
      openAnchorModal({ mode: 'create', x, y });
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

  canvasWrap.addEventListener('pointerup', (e) => {
    if (dragIndex < 0) return;
    const wasIndex = dragIndex;
    dragIndex = -1;
    try { canvasWrap.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    if (!dragMoved) {
      openAnchorModal({ mode: 'edit', index: wasIndex });
    }
  });

  // ---- anchor modal ----
  type AnchorModalOpts =
    | { mode: 'create'; x: number; y: number }
    | { mode: 'edit'; index: number };

  function openAnchorModal(opts: AnchorModalOpts): void {
    const initial = opts.mode === 'edit' ? draft.anchors[opts.index] : null;
    const initLabel = initial?.label ?? '';
    const initFacing = initial?.facingDeg ?? 0;

    modalHost.hidden = false;
    modalHost.innerHTML = `
      <div class="modal-card">
        <h3>${opts.mode === 'create' ? 'New anchor' : 'Edit anchor'}</h3>
        <div class="modal-sub">${
          opts.mode === 'create'
            ? `Drop a QR code marker at this spot on the wall.`
            : `Tap the wall direction the prospect faces when looking at the QR.`
        }</div>
        <div class="modal-row">
          <label for="anchor-label-input">Label</label>
          <input type="text" id="anchor-label-input" placeholder="Suite Entrance" value="${escapeHtml(initLabel)}"/>
        </div>
        <div class="modal-row">
          <label>QR is on the wall toward the...</label>
          <div class="facing-picker" id="facing-picker">
            <span class="spacer"></span>
            <button type="button" data-deg="0" title="Up">&uarr;</button>
            <span class="spacer"></span>
            <button type="button" data-deg="270" title="Left">&larr;</button>
            <span class="center-label">of the<br/>plan</span>
            <button type="button" data-deg="90" title="Right">&rarr;</button>
            <span class="spacer"></span>
            <button type="button" data-deg="180" title="Down">&darr;</button>
            <span class="spacer"></span>
          </div>
          <div class="text-[11px] text-midnight/60 mt-2 text-center">
            Look at the floor plan. Which direction is the QR wall from this dot?
          </div>
        </div>
        <div class="modal-actions">
          ${opts.mode === 'edit' ? '<button type="button" class="danger" id="anchor-delete">Delete</button>' : ''}
          <button type="button" class="secondary" id="anchor-cancel">Cancel</button>
          <button type="button" class="primary" id="anchor-save">${opts.mode === 'create' ? 'Add anchor' : 'Save'}</button>
        </div>
      </div>
    `;

    const labelInput = document.getElementById('anchor-label-input') as HTMLInputElement;
    const picker     = document.getElementById('facing-picker')      as HTMLElement;
    const cancelBtn  = document.getElementById('anchor-cancel')      as HTMLButtonElement;
    const saveBtn    = document.getElementById('anchor-save')        as HTMLButtonElement;
    const deleteBtn  = document.getElementById('anchor-delete')      as HTMLButtonElement | null;

    let chosenFacing = initFacing;
    function setActive(deg: number): void {
      picker.querySelectorAll<HTMLButtonElement>('button[data-deg]').forEach(btn => {
        btn.classList.toggle('is-active', Number(btn.dataset.deg) === deg);
      });
    }
    setActive(chosenFacing);
    picker.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-deg]') as HTMLButtonElement | null;
      if (!btn) return;
      chosenFacing = Number(btn.dataset.deg) || 0;
      setActive(chosenFacing);
    });

    labelInput.focus();
    labelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveBtn.click();
    });

    cancelBtn.addEventListener('click', closeModal);
    modalHost.addEventListener('click', (e) => {
      if (e.target === modalHost) closeModal();
    }, { once: true });

    saveBtn.addEventListener('click', () => {
      const label = labelInput.value.trim();
      if (!label) {
        labelInput.focus();
        labelInput.style.borderColor = '#ec4325';
        return;
      }
      if (opts.mode === 'create') {
        const id = uniqueAnchorId(slugify(label));
        draft.anchors.push({ id, label, x: opts.x, y: opts.y, facingDeg: chosenFacing });
      } else {
        const a = draft.anchors[opts.index];
        a.label = label;
        a.facingDeg = chosenFacing;
        a.id = uniqueAnchorId(slugify(label), opts.index);
      }
      renderDots();
      closeModal();
    });

    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        if (opts.mode !== 'edit') return;
        if (!confirm(`Delete anchor "${draft.anchors[opts.index].label}"?`)) return;
        draft.anchors.splice(opts.index, 1);
        renderDots();
        closeModal();
      });
    }
  }

  function closeModal(): void {
    modalHost.hidden = true;
    modalHost.innerHTML = '';
  }

  function uniqueAnchorId(base: string, ignoreIndex = -1): string {
    let id = base;
    let n = 2;
    while (draft.anchors.some((a, i) => i !== ignoreIndex && a.id === id)) {
      id = `${base}-${n++}`;
    }
    return id;
  }

  // ---- preview ----
  previewBtn.addEventListener('click', () => {
    if (!draft.slug || draft.anchors.length === 0 || !convertedImageDataUrl) {
      flashStatus('Place at least one anchor first.', 'error');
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
      flashStatus(err instanceof Error ? err.message : String(err), 'error');
      return;
    }
    saveDraft();
    location.hash = `#/tour?p=preview&a=${encodeURIComponent(draft.anchors[0].id)}`;
  });

  // ---- publish ----
  publishBtn.addEventListener('click', async () => {
    if (publishBtn.disabled) return;
    if (!repoCtx) {
      flashStatus(
        'Publish only works on the live site (vstrake.github.io/...). When testing locally, use Preview tour or the manual download.',
        'error'
      );
      return;
    }

    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = await openTokenModal(repoCtx.owner, repoCtx.repo);
      if (!token) return;
      localStorage.setItem(TOKEN_KEY, token);
    }

    publishBtn.disabled = true;
    flashStatus('Publishing...', 'info');
    try {
      const jsonPayload = buildPropertyPayload(draft);
      const jsonText = JSON.stringify(jsonPayload, null, 2);

      flashStatus('Uploading floor plan image...', 'info');
      await uploadFile({
        owner: repoCtx.owner,
        repo: repoCtx.repo,
        path: `public/floorplans/${draft.slug}.${draft.imageExt}`,
        contentBase64: dataUrlToBase64(convertedImageDataUrl),
        message: `Add floor plan for ${draft.name || draft.slug}`,
        token
      });

      flashStatus('Uploading property data...', 'info');
      await uploadFile({
        owner: repoCtx.owner,
        repo: repoCtx.repo,
        path: `properties/${draft.slug}.json`,
        contentBase64: utf8ToBase64(jsonText),
        message: `Add property ${draft.name || draft.slug}`,
        token
      });

      const liveBaseUrl = `${location.origin}${location.pathname}`;
      flashStatus(
        `Pushed to GitHub. Pages will rebuild in 30 to 90 seconds.`,
        'success'
      );
      publishBtn.disabled = false;
      await renderPublishedView(liveBaseUrl, draft);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/401|403/.test(msg)) {
        // Token bad — clear and retry next time
        localStorage.removeItem(TOKEN_KEY);
        flashStatus(
          `Authentication failed. Click Publish again to enter a fresh token. Error: ${msg}`,
          'error'
        );
      } else {
        flashStatus(`Publish failed: ${msg}`, 'error');
      }
      publishBtn.disabled = false;
    }
  });

  // ---- legacy export buttons (still useful for offline broker setups) ----
  exportJsonBtn.addEventListener('click', () => {
    if (!draft.slug || draft.anchors.length === 0) {
      flashStatus('Set a name and place at least one anchor first.', 'error');
      return;
    }
    const json = JSON.stringify(buildPropertyPayload(draft), null, 2);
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
      flashStatus('Upload a floor plan first.', 'error');
      return;
    }
    const a = document.createElement('a');
    a.href = convertedImageDataUrl;
    a.download = `${draft.slug}.${draft.imageExt}`;
    a.click();
  });

  exportPrintBtn.addEventListener('click', () => {
    const liveBaseUrl = `${location.origin}${location.pathname}`;
    openPrintWindow(draft, liveBaseUrl);
  });

  function flashStatus(msg: string, kind: 'info' | 'success' | 'error'): void {
    publishStatus.className = 'publish-status' + (kind === 'success' ? ' success' : kind === 'error' ? ' error' : '');
    publishStatus.textContent = msg;
  }

  async function renderPublishedView(liveBaseUrl: string, d: PropertyDraft): Promise<void> {
    const cells = await Promise.all(d.anchors.map(async (a) => {
      const url = `${liveBaseUrl}#/tour?p=${encodeURIComponent(d.slug)}&a=${encodeURIComponent(a.id)}`;
      const dataUrl = await QRCode.toDataURL(url, { width: 240, margin: 1, errorCorrectionLevel: 'M' });
      return { url, dataUrl, label: a.label };
    }));

    publishedView.classList.remove('hidden');
    publishedView.innerHTML = `
      <div class="text-[11px] uppercase tracking-wide font-bold text-midnight/70 mb-1">Live URL</div>
      <div class="live-url mb-3">
        <a href="${liveBaseUrl}#/tour?p=${encodeURIComponent(d.slug)}&a=${encodeURIComponent(d.anchors[0].id)}" target="_blank">${liveBaseUrl}#/tour?p=${escapeHtml(d.slug)}&a=${escapeHtml(d.anchors[0].id)}</a>
      </div>
      <div class="flex gap-2 mb-4 flex-wrap">
        <button id="open-print" class="btn-primary">Open print sheet</button>
        <button id="copy-link" class="btn-primary" style="background:#fff; color:#001C29; border:1px solid #001C29;">Copy first link</button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-4">
        ${cells.map(c => `
          <div class="print-cell">
            <img src="${c.dataUrl}" alt="QR for ${escapeHtml(c.label)}" style="width:100%; height:auto;"/>
            <div class="cell-label">${escapeHtml(c.label)}</div>
            <div class="cell-sub">${escapeHtml(c.url)}</div>
          </div>
        `).join('')}
      </div>
    `;

    document.getElementById('open-print')?.addEventListener('click', () => openPrintWindow(d, liveBaseUrl));
    document.getElementById('copy-link')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(cells[0].url);
        flashStatus('Copied first anchor URL to clipboard.', 'success');
      } catch {
        flashStatus('Copy failed. Long-press the URL above to copy manually.', 'error');
      }
    });
  }

  function openTokenModal(owner: string, repo: string): Promise<string | null> {
    return new Promise((resolve) => {
      modalHost.hidden = false;
      modalHost.innerHTML = `
        <div class="modal-card">
          <h3>Connect to GitHub</h3>
          <div class="modal-sub">
            One-time setup. Paste a Personal Access Token so the admin tool can publish
            new properties straight to your repo. Token is stored only on this device.
          </div>
          <div class="modal-row">
            <label>Step 1: create a fine-grained token</label>
            <ol class="text-[12px] text-midnight/80 leading-relaxed list-decimal pl-5">
              <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" class="text-denim underline" style="color:#2D75B2;">github.com/settings/personal-access-tokens/new</a></li>
              <li>Token name: <code>wayfinder-admin</code></li>
              <li>Resource owner: <code>${escapeHtml(owner)}</code></li>
              <li>Repository access: <strong>Only select repositories</strong> &rarr; <code>${escapeHtml(repo)}</code></li>
              <li>Repository permissions: <strong>Contents</strong> &rarr; <strong>Read and write</strong></li>
              <li>Click <strong>Generate token</strong>, copy the value.</li>
            </ol>
          </div>
          <div class="modal-row">
            <label for="token-input">Step 2: paste it here</label>
            <input type="password" id="token-input" placeholder="github_pat_..." autocomplete="off"/>
          </div>
          <div class="modal-actions">
            <button type="button" class="secondary" id="token-cancel">Cancel</button>
            <button type="button" class="primary" id="token-save">Save &amp; publish</button>
          </div>
        </div>
      `;
      const input = document.getElementById('token-input') as HTMLInputElement;
      input.focus();
      const cancel = () => { closeModal(); resolve(null); };
      const save = () => {
        const v = input.value.trim();
        if (!v) { input.style.borderColor = '#ec4325'; return; }
        closeModal();
        resolve(v);
      };
      document.getElementById('token-cancel')?.addEventListener('click', cancel);
      document.getElementById('token-save')?.addEventListener('click', save);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    });
  }

  // ---- draft persistence ----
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
      // Migrate legacy drafts where facingDeg might be undefined.
      parsed.anchors = parsed.anchors.map(a => ({ ...a, facingDeg: a.facingDeg ?? 0 }));
      Object.assign(draft, parsed);
      fName.value    = draft.name;
      fSlug.value    = draft.slug;
      fAddress.value = draft.address;
      fNrd.value     = String(draft.northRotationDeg);
      fPpf.value     = String(draft.pixelsPerFoot);
      if (img) {
        convertedImageDataUrl = img;
        canvasImg.src = img;
        detailsSection.classList.remove('hidden');
        anchorSection.classList.remove('hidden');
        uploadStatus.innerHTML = `<span style="color:#2D75B2;">Restored ${draft.imageWidth} x ${draft.imageHeight} px from your last session.</span>`;
      }
      renderDots();
      renderPublishVisibility();
      return true;
    } catch {
      return false;
    }
  }

  restoreDraft();
}

function buildPropertyPayload(draft: PropertyDraft): Property {
  return {
    slug: draft.slug,
    name: draft.name || draft.slug,
    address: draft.address,
    floorPlanImage: `/floorplans/${draft.slug}.${draft.imageExt}`,
    imageWidth: draft.imageWidth,
    imageHeight: draft.imageHeight,
    northRotationDeg: draft.northRotationDeg,
    pixelsPerFoot: draft.pixelsPerFoot,
    anchors: draft.anchors.map(a => ({
      id: a.id, label: a.label, x: a.x, y: a.y,
      ...(a.facingDeg ? { facingDeg: a.facingDeg } : {})
    })) as Anchor[]
  };
}

interface UploadFileOpts {
  owner: string;
  repo: string;
  path: string;
  contentBase64: string;
  message: string;
  token: string;
}

async function uploadFile(opts: UploadFileOpts): Promise<void> {
  const { owner, repo, path, contentBase64, message, token } = opts;
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  // Look up existing sha (if any) so we update rather than 422.
  let sha: string | undefined;
  const lookup = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path).replace(/%2F/g, '/')}?ref=main`,
    { headers }
  );
  if (lookup.status === 200) {
    const data = await lookup.json();
    if (typeof data.sha === 'string') sha = data.sha;
  } else if (lookup.status !== 404) {
    const text = await lookup.text();
    throw new Error(`Lookup failed: ${lookup.status} ${text.slice(0, 200)}`);
  }

  const put = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path).replace(/%2F/g, '/')}`,
    {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        content: contentBase64,
        branch: 'main',
        ...(sha ? { sha } : {})
      })
    }
  );
  if (!put.ok) {
    const text = await put.text();
    throw new Error(`${put.status}: ${text.slice(0, 200)}`);
  }
}

function dataUrlToBase64(dataUrl: string): string {
  const i = dataUrl.indexOf(',');
  if (i < 0) throw new Error('Bad data URL');
  return dataUrl.slice(i + 1);
}

function utf8ToBase64(s: string): string {
  // btoa() requires Latin-1; encode UTF-8 first.
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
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

async function openPrintWindow(draft: PropertyDraft, liveBaseUrl: string): Promise<void> {
  if (draft.anchors.length === 0) {
    alert('Place at least one anchor first.');
    return;
  }
  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) {
    alert('Pop-up blocked. Allow pop-ups for this site to print the QR sheet.');
    return;
  }

  const cells = await Promise.all(draft.anchors.map(async (a) => {
    const url = `${liveBaseUrl}#/tour?p=${encodeURIComponent(draft.slug)}&a=${encodeURIComponent(a.id)}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 360, margin: 1, errorCorrectionLevel: 'M' });
    return { url, dataUrl, label: a.label };
  }));

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(draft.name || draft.slug)} - QR sheet</title>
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
