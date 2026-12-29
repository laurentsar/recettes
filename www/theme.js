/* Apparence : Auto (réglage du téléphone), Clair ou Sombre. Chargé avant la page pour éviter un éclair sombre. */
const _mqLight = window.matchMedia('(prefers-color-scheme: light)');
function themePref(){ try { return localStorage.getItem('theme') || 'auto'; } catch(e){ return 'auto'; } }
function applyTheme(){
  const p = themePref(), light = p === 'light' || (p === 'auto' && _mqLight.matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = light ? '#faf5ee' : '#1a120b';
  // Icônes de la barre d'état Android lisibles sur le fond choisi.
  try { const SB = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SystemBars; if (SB) SB.setStyle({ style: light ? 'LIGHT' : 'DARK' }).catch(() => {}); } catch(e){}
}
function setTheme(p){ try { localStorage.setItem('theme', p); } catch(e){} applyTheme(); renderThemePanel(); }
function renderThemePanel(){
  const el = document.getElementById('theme-panel'); if (!el) return;
  const cur = themePref();
  el.innerHTML = `<div class="theme-row">${[['auto', '📱 Auto'], ['light', '☀️ Clair'], ['dark', '🌙 Sombre']].map(([k, l]) => `<button data-th="${k}" aria-pressed="${cur === k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</div><p class="settings-note">Auto suit le réglage clair ou sombre du téléphone.</p>`;
  el.querySelectorAll('[data-th]').forEach(b => { b.onclick = () => setTheme(b.dataset.th); });
}
if (_mqLight.addEventListener) _mqLight.addEventListener('change', applyTheme);
document.addEventListener('visibilitychange', () => { if (!document.hidden) applyTheme(); });
document.addEventListener('DOMContentLoaded', applyTheme);
applyTheme();
