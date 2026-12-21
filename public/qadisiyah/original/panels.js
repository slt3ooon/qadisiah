function switchAboutFaqTab(tab) {
  const pAbout = document.getElementById('af-panel-about');
  const pFaq = document.getElementById('af-panel-faq');
  const bAbout = document.getElementById('af-tab-about');
  const bFaq = document.getElementById('af-tab-faq');
  const isAbout = tab === 'about';
  if (pAbout) pAbout.classList.toggle('hidden', !isAbout);
  if (pFaq) pFaq.classList.toggle('hidden', isAbout);
  if (bAbout) bAbout.className = isAbout ? 'py-2 rounded-xl text-xs font-black bg-moe-600 text-white shadow-sm transition' : 'py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-navy-900 transition';
  if (bFaq) bFaq.className = !isAbout ? 'py-2 rounded-xl text-xs font-black bg-moe-600 text-white shadow-sm transition' : 'py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-navy-900 transition';
}


function closePanel() {
  window.parent.postMessage('qadisiyah:close-original-panel', window.location.origin);
}

function closeAboutFaqModal() {
  closePanel();
}

function finishBrandIntro() {
  (window.__qbT || []).forEach(clearTimeout);
  document.getElementById('brand-intro-splash').classList.add('intro-done');
  window.setTimeout(closePanel, 400);
}

function openSupportWhatsApp() {
  window.open('https://wa.me/qr/7PCVZ4GGQWULE1', '_blank', 'noopener,noreferrer');
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closePanel();
});

const panel = new URLSearchParams(window.location.search).get('panel');
const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
document.documentElement.dataset.theme = dark ? 'dark' : 'light';
document.documentElement.dataset.style = 'glass';

if (panel === 'intro') {
  document.getElementById('about-faq-modal').remove();
  window.addEventListener('DOMContentLoaded', () => window.qbPlayIntro(true));
} else {
  document.getElementById('brand-intro-splash').remove();
  document.getElementById('about-faq-modal').classList.remove('hidden');
  switchAboutFaqTab(panel === 'faq' ? 'faq' : 'about');
}
