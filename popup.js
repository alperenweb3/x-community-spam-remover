const COMMUNITY_URL = 'https://x.com/i/communities/2009788573893943463';

const KEY_ENABLED  = 'enabled';
const KEY_PATTERNS = 'patterns';
const KEY_COUNT    = 'bannedCount';

const DEFAULT_PATTERNS = [
  'moonshot\\.com/vote/',
  'vote for .{1,60} to get listed on moonshot',
  'get listed on moonshot',
  '\\.pump\\b.*moonshot',
];

const toggle      = document.getElementById('toggle');
const communityBtn = document.getElementById('goCommunity');
const countEl  = document.getElementById('count');
const textarea = document.getElementById('patterns');
const saveBtn  = document.getElementById('save');
const msgEl    = document.getElementById('msg');

// Load stored values
chrome.storage.sync.get([KEY_ENABLED, KEY_PATTERNS, KEY_COUNT], result => {
  toggle.checked  = !!result[KEY_ENABLED];
  countEl.textContent = result[KEY_COUNT] || 0;
  textarea.value  = (result[KEY_PATTERNS] || DEFAULT_PATTERNS).join('\n');
});

// Open community in current tab (keeps popup closed automatically)
communityBtn.addEventListener('click', () => {
  chrome.tabs.update({ url: COMMUNITY_URL });
  window.close();
});

// Toggle enable/disable
toggle.addEventListener('change', () => {
  chrome.storage.sync.set({ [KEY_ENABLED]: toggle.checked });
});

// Save patterns
saveBtn.addEventListener('click', () => {
  const patterns = textarea.value
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  // Validate each line is a valid regex
  const invalid = patterns.filter(p => { try { new RegExp(p); return false; } catch { return true; } });
  if (invalid.length) {
    msgEl.style.color = '#f4212e';
    msgEl.textContent = `Invalid regex: ${invalid[0]}`;
    return;
  }

  chrome.storage.sync.set({ [KEY_PATTERNS]: patterns }, () => {
    msgEl.style.color = '#00ba7c';
    msgEl.textContent = 'Saved!';
    setTimeout(() => { msgEl.textContent = ''; }, 2000);
  });
});
