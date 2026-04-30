import { listProperties } from '../lib/properties';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]!));
}

export function renderLanding(root: HTMLElement): void {
  const props = listProperties();

  const cards = props.length === 0
    ? `<div class="bg-white border border-steel rounded p-6 text-sm text-midnight/70">
        No properties configured yet. Use the
        <a href="#/admin" class="text-denim font-bold underline">admin tool</a>
        to set one up.
      </div>`
    : props.map(p => `
      <article class="bg-white border border-steel rounded p-5">
        <h3 class="font-serif text-xl text-midnight mb-1">${escapeHtml(p.name)}</h3>
        <div class="text-xs text-midnight/70 mb-3">${escapeHtml(p.address)}</div>
        <div class="text-[11px] uppercase tracking-wide font-bold text-midnight/60 mb-2">Tour entry points</div>
        <div class="flex flex-wrap gap-2">
          ${p.anchors.map(a => `
            <a href="#/tour?p=${encodeURIComponent(p.slug)}&a=${encodeURIComponent(a.id)}"
               class="anchor-chip">${escapeHtml(a.label)}</a>
          `).join('')}
        </div>
      </article>
    `).join('');

  root.innerHTML = `
    <div class="min-h-screen bg-parchment">
      <div class="pepper-bar"></div>
      <header class="header-bar">
        <h1 class="font-serif text-xl tracking-wide">Partners Wayfinder</h1>
      </header>

      <div class="max-w-3xl mx-auto p-5 sm:p-8">
        <p class="text-sm text-midnight/80 mb-6 max-w-prose">
          Indoor wayfinding for commercial real estate tours. Prospects scan a QR code on
          the wall, the floor plan opens on their phone, and the plan stays oriented to
          the direction they are facing as they walk the suite.
        </p>

        <h2 class="font-serif text-2xl mb-3">Demo properties</h2>
        <div class="grid gap-4 mb-10">
          ${cards}
        </div>

        <div class="text-xs text-midnight/60 border-t border-steel pt-4">
          <a href="#/admin" class="text-denim font-bold uppercase tracking-wide">Admin tool</a>
          <span class="mx-2">·</span>
          Open a tour link on a phone with motion access enabled to see live rotation.
        </div>
      </div>
    </div>
  `;
}
