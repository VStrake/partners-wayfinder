import './styles.css';
import { renderLanding } from './pages/landing';
import { renderTour } from './pages/tour';
import { renderAdmin } from './pages/admin';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app root element');

function parseHash(): { path: string; params: URLSearchParams } {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathRaw, query] = raw.split('?');
  return { path: pathRaw || '', params: new URLSearchParams(query || '') };
}

function dispatch(): void {
  const { path, params } = parseHash();
  app!.innerHTML = '';
  if (path === '' || path === 'home') {
    renderLanding(app!);
    return;
  }
  if (path === 'tour') {
    renderTour(app!, params);
    return;
  }
  if (path === 'admin') {
    renderAdmin(app!, params);
    return;
  }
  app!.innerHTML = `
    <div class="min-h-screen bg-parchment">
      <div class="pepper-bar"></div>
      <header class="header-bar"><h1 class="font-serif text-xl">Partners Wayfinder</h1></header>
      <div class="p-8">
        <h2 class="font-serif text-2xl mb-3">Page not found</h2>
        <a href="#/" class="btn-primary">Back to home</a>
      </div>
    </div>
  `;
}

dispatch();
window.addEventListener('hashchange', dispatch);
window.addEventListener('popstate', dispatch);
