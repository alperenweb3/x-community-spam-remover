const K = SR.KEYS;

const toggle       = document.getElementById('toggle');
const communityBtn = document.getElementById('goCommunity');
const countEl      = document.getElementById('count');
const resetBtn     = document.getElementById('reset');
const patternsEl   = document.getElementById('patterns');
const whitelistEl  = document.getElementById('whitelist');
const communityEl  = document.getElementById('community');
const saveBtn      = document.getElementById('save');
const msgEl        = document.getElementById('msg');
const logEl        = document.getElementById('log');

function showMsg(text, ok = true) {
  msgEl.style.color = ok ? '#00ba7c' : '#f4212e';
  msgEl.textContent = text;
  if (ok) setTimeout(() => { msgEl.textContent = ''; }, 2000);
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function renderLog(log) {
  logEl.replaceChildren();
  if (!log || !log.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No bans yet.';
    logEl.appendChild(li);
    return;
  }
  for (const entry of log) {
    const li = document.createElement('li');
    const name = document.createElement('a');
    name.textContent = entry.handle ? `@${entry.handle}` : '(unknown)';
    name.href = entry.url || (entry.handle ? `https://x.com/${entry.handle}` : '#');
    name.target = '_blank';
    name.rel = 'noopener';
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = timeAgo(entry.at);
    li.append(name, time);
    logEl.appendChild(li);
  }
}

function isValidCommunityUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' &&
      ['x.com', 'twitter.com'].includes(u.hostname) &&
      u.pathname.startsWith('/i/communities/');
  } catch { return false; }
}

// ── Load ─────────────────────────────────────────────────────────────────────

chrome.storage.sync.get([K.ENABLED, K.PATTERNS, K.WHITELIST, K.COMMUNITY, K.COUNT], r => {
  toggle.checked      = !!r[K.ENABLED];
  countEl.textContent = r[K.COUNT] || 0;
  patternsEl.value    = (r[K.PATTERNS] || SR.DEFAULT_PATTERNS).join('\n');
  whitelistEl.value   = (r[K.WHITELIST] || []).map(h => '@' + h).join('\n');
  communityEl.value   = r[K.COMMUNITY] || SR.DEFAULT_COMMUNITY_URL;
});

chrome.storage.local.get([K.LOG], r => renderLog(r[K.LOG]));

// Live-update while the popup is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && K.COUNT in changes) countEl.textContent = changes[K.COUNT].newValue || 0;
  if (area === 'local' && K.LOG in changes) renderLog(changes[K.LOG].newValue);
});

// ── Actions ──────────────────────────────────────────────────────────────────

communityBtn.addEventListener('click', () => {
  chrome.storage.sync.get([K.COMMUNITY], r => {
    chrome.tabs.update({ url: r[K.COMMUNITY] || SR.DEFAULT_COMMUNITY_URL });
    window.close();
  });
});

toggle.addEventListener('change', () => {
  chrome.storage.sync.set({ [K.ENABLED]: toggle.checked });
});

resetBtn.addEventListener('click', () => {
  chrome.storage.sync.set({ [K.COUNT]: 0 });
  chrome.storage.local.set({ [K.LOG]: [] });
  showMsg('Counter reset.');
});

saveBtn.addEventListener('click', () => {
  const patterns = patternsEl.value
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const invalid = patterns.find(p => { try { new RegExp(p); return false; } catch { return true; } });
  if (invalid) return showMsg(`Invalid regex: ${invalid}`, false);
  if (!patterns.length) return showMsg('Add at least one pattern.', false);

  const community = communityEl.value.trim() || SR.DEFAULT_COMMUNITY_URL;
  if (!isValidCommunityUrl(community)) {
    return showMsg('Community URL must look like https://x.com/i/communities/…', false);
  }

  const whitelist = SR.parseHandles(whitelistEl.value);
  whitelistEl.value = whitelist.map(h => '@' + h).join('\n');

  chrome.storage.sync.set({
    [K.PATTERNS]:  patterns,
    [K.WHITELIST]: whitelist,
    [K.COMMUNITY]: community,
  }, () => showMsg('Saved!'));
});
