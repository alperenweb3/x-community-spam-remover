const K = SR.KEYS;

let isEnabled    = false;
let compiled     = compilePatterns(SR.DEFAULT_PATTERNS);
let whitelist    = new Set();
let queue        = [];
let running      = false;

// ── Injected styles ──────────────────────────────────────────────────────────

const style = document.createElement('style');
style.textContent = `
  article.sr-flagged {
    box-shadow: inset 3px 0 0 #f4212e;
    background-color: rgba(244, 33, 46, 0.06);
  }
  article.sr-banned {
    opacity: 0.45;
  }
  .sr-ban-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    border-radius: 50%;
    width: 34px;
    height: 34px;
    padding: 0;
    cursor: pointer;
    color: #f4212e;
    flex-shrink: 0;
    transition: background .15s, color .15s, opacity .15s;
  }
  .sr-ban-btn:hover {
    background: rgba(244, 33, 46, 0.12);
  }
  .sr-ban-btn[data-state="queued"] {
    cursor: wait;
    opacity: 0.6;
  }
  .sr-ban-btn[data-state="processing"] {
    cursor: not-allowed;
    opacity: 0.5;
    animation: sr-spin 0.9s linear infinite;
  }
  .sr-ban-btn[data-state="done"] {
    color: #00ba7c;
    animation: none;
  }
  @keyframes sr-spin {
    to { transform: rotate(360deg); }
  }
`;
document.head.appendChild(style);

// ── Settings ─────────────────────────────────────────────────────────────────

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Compile once, not per article. An invalid pattern falls back to a literal match.
function compilePatterns(list) {
  return (list || []).map(p => {
    try { return new RegExp(p, 'i'); }
    catch { return new RegExp(escapeRegex(p), 'i'); }
  });
}

function loadSettings() {
  return new Promise(resolve => {
    chrome.storage.sync.get([K.ENABLED, K.PATTERNS, K.WHITELIST], r => {
      isEnabled = !!r[K.ENABLED];
      compiled  = compilePatterns(r[K.PATTERNS] || SR.DEFAULT_PATTERNS);
      whitelist = new Set(r[K.WHITELIST] || []);
      resolve();
    });
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  let rescan = false;
  if (K.ENABLED in changes)   { isEnabled = !!changes[K.ENABLED].newValue; rescan = true; }
  if (K.PATTERNS in changes)  { compiled  = compilePatterns(changes[K.PATTERNS].newValue || SR.DEFAULT_PATTERNS); rescan = true; }
  if (K.WHITELIST in changes) { whitelist = new Set(changes[K.WHITELIST].newValue || []); rescan = true; }
  if (rescan) resetAndRescan();
});

// ── Spam detection ────────────────────────────────────────────────────────────

function getAuthorHandle(article) {
  for (const a of article.querySelectorAll('[data-testid="User-Name"] a[href^="/"]')) {
    const m = a.getAttribute('href').match(/^\/([A-Za-z0-9_]{1,15})$/);
    if (m) return m[1];
  }
  return null;
}

function getPostUrl(article) {
  const a = article.querySelector('a[href*="/status/"] time')?.closest('a');
  return a ? a.href : null;
}

function isSpam(article) {
  const handle = getAuthorHandle(article);
  if (handle && whitelist.has(handle.toLowerCase())) return false;
  const text = article.textContent;
  return compiled.some(re => re.test(text));
}

// ── DOM helpers ───────────────────────────────────────────────────────────────

const sleep = ms => new Promise(r => setTimeout(r, ms));

function pressEscape() {
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true })
  );
}

async function waitForSelector(selector, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const el = document.querySelector(selector);
    if (el) return el;
    await sleep(100);
  }
  return null;
}

async function waitForText(selector, text, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const el of document.querySelectorAll(selector)) {
      if (el.textContent.includes(text)) return el;
    }
    for (const iframe of document.querySelectorAll('iframe')) {
      try {
        const doc = iframe.contentDocument;
        if (!doc) continue;
        for (const el of doc.querySelectorAll(selector)) {
          if (el.textContent.includes(text)) return el;
        }
      } catch { /* cross-origin */ }
    }
    await sleep(150);
  }
  return null;
}

async function waitForDoneButton(timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const heading = document.querySelector('h2#modal-header');
    if (heading && heading.textContent.includes('Ban from Community')) {
      for (const btn of document.querySelectorAll('button[role="button"]')) {
        if (btn.textContent.trim() === 'Done') return btn;
      }
    }
    await sleep(150);
  }
  return null;
}

// ── Stats ─────────────────────────────────────────────────────────────────────

function recordBan(handle, url) {
  chrome.storage.sync.get([K.COUNT], r => {
    chrome.storage.sync.set({ [K.COUNT]: (r[K.COUNT] || 0) + 1 });
  });
  chrome.storage.local.get([K.LOG], r => {
    const log = r[K.LOG] || [];
    log.unshift({ handle, url, at: Date.now() });
    chrome.storage.local.set({ [K.LOG]: log.slice(0, SR.LOG_LIMIT) });
  });
}

// ── Core ban action ───────────────────────────────────────────────────────────

async function processArticle(article) {
  // Read these before the menu opens; the article may re-render afterwards.
  const handle = getAuthorHandle(article);
  const url    = getPostUrl(article);

  const caret = article.querySelector('button[data-testid="caret"]');
  if (!caret) return false;
  caret.click();

  const menu = await waitForSelector('[role="menu"]', 2000);
  if (!menu) { pressEscape(); return false; }

  let banLink = null;
  for (const a of menu.querySelectorAll('a[href]')) {
    if (a.href.includes('/remove_community_member/')) { banLink = a; break; }
  }
  if (!banLink) { pressEscape(); return false; }
  banLink.click();

  const topicBtn = await waitForText('button.list-btn', 'Keep posts on topic', 6000);
  if (!topicBtn) { pressEscape(); return false; }
  topicBtn.click();

  const doneBtn = await waitForDoneButton(6000);
  if (doneBtn) doneBtn.click();

  recordBan(handle, url);
  return true;
}

// ── Queue ─────────────────────────────────────────────────────────────────────

async function drainQueue() {
  if (running) return;
  running = true;

  while (queue.length > 0) {
    const { article, btn } = queue.shift();
    if (!article.isConnected) continue;

    btn.dataset.state = 'processing';
    btn.innerHTML = spinnerSVG();

    try {
      const ok = await processArticle(article);
      if (ok) {
        btn.dataset.state = 'done';
        btn.innerHTML = checkSVG();
        btn.title = 'Banned';
        article.classList.add('sr-banned');
      } else {
        btn.dataset.state = '';
        btn.innerHTML = banSVG();
        btn.title = 'Ban failed — try again';
      }
    } catch (err) {
      console.error('[SpamRemover]', err);
      pressEscape();
      btn.dataset.state = '';
      btn.innerHTML = banSVG();
    }

    if (queue.length > 0) await sleep(2000);
  }

  running = false;
}

// ── Button injection ──────────────────────────────────────────────────────────

function injectBanButton(article) {
  if (article.querySelector('.sr-ban-btn')) return;

  // The action bar (reply/repost/like row) is always visible and unclipped.
  // The top-right area where the caret lives has overflow:hidden which clips
  // injected elements — that's why we target the bottom bar instead.
  const actionBar = article.querySelector('[role="group"]');
  if (!actionBar) return;

  const handle = getAuthorHandle(article);
  const btn = document.createElement('button');
  btn.className = 'sr-ban-btn';
  btn.title     = handle ? `Ban @${handle} from Community` : 'Ban spammer from Community';
  btn.innerHTML = banSVG();

  btn.addEventListener('click', e => {
    e.stopPropagation();
    e.preventDefault();
    if (btn.dataset.state) return; // queued, processing or done
    btn.dataset.state = 'queued';
    btn.title = 'Queued…';
    queue.push({ article, btn });
    drainQueue();
  });

  const wrapper = document.createElement('div');
  wrapper.className = 'sr-ban-wrap';
  wrapper.style.cssText = 'display:flex;align-items:center;justify-content:center;';
  wrapper.appendChild(btn);
  actionBar.appendChild(wrapper);
}

// ── SVG icons ─────────────────────────────────────────────────────────────────

function banSVG() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M12 3.75c-4.55 0-8.25 3.69-8.25 8.25 0 1.92.66 3.68 1.75 5.08L17.09 5.5C15.68 4.4 13.92 3.75 12 3.75zm6.5 3.17L6.92 18.5c1.4 1.1 3.16 1.75 5.08 1.75 4.56 0 8.25-3.69 8.25-8.25 0-1.92-.65-3.68-1.75-5.08zM1.75 12C1.75 6.34 6.34 1.75 12 1.75S22.25 6.34 22.25 12 17.66 22.25 12 22.25 1.75 17.66 1.75 12z"/>
  </svg>`;
}

function spinnerSVG() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M12 4V2A10 10 0 0 0 2 12h2a8 8 0 0 1 8-8z"/>
  </svg>`;
}

function checkSVG() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>
  </svg>`;
}

// ── Scanner ───────────────────────────────────────────────────────────────────

function scan() {
  if (!isEnabled) return;

  for (const article of document.querySelectorAll('article[data-testid="tweet"]')) {
    if (article.dataset.srChecked) continue;
    article.dataset.srChecked = '1';

    if (isSpam(article)) {
      article.classList.add('sr-flagged');
      injectBanButton(article);
    }
  }
}

// Clear flags and buttons (except bans that are queued, running or finished)
// so the page reflects new settings right away, then scan again.
function resetAndRescan() {
  for (const article of document.querySelectorAll('article[data-sr-checked]')) {
    const btn = article.querySelector('.sr-ban-btn');
    if (btn && btn.dataset.state) continue;
    btn?.closest('.sr-ban-wrap')?.remove();
    article.classList.remove('sr-flagged');
    delete article.dataset.srChecked;
  }
  scan();
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────

(async () => {
  await loadSettings();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan();
})();

// Manual re-scan from the DevTools console.
window.__srRescan = resetAndRescan;
