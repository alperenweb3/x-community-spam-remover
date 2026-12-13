// Shared constants for content.js and popup.js.
// Loaded before both scripts (see manifest.json and popup.html).

const SR = {
  KEYS: {
    ENABLED:   'enabled',        // sync
    PATTERNS:  'patterns',       // sync
    WHITELIST: 'whitelist',      // sync
    COMMUNITY: 'communityUrl',   // sync
    COUNT:     'bannedCount',    // sync: total bans, kept across sessions
    LOG:       'banLog',         // local: recent bans [{ handle, url, at }]
  },

  DEFAULT_COMMUNITY_URL: 'https://x.com/i/communities/2009788573893943463',

  DEFAULT_PATTERNS: [
    'moonshot\\.com/vote/',
    'vote for .{1,60} to get listed on moonshot',
    'get listed on moonshot',
    '\\.pump\\b.*moonshot',
  ],

  LOG_LIMIT: 50,

  // Lowercase handles without "@", one per line or separated by commas/spaces.
  parseHandles(text) {
    return [...new Set(
      String(text || '')
        .split(/[\s,]+/)
        .map(h => h.trim().replace(/^@/, '').toLowerCase())
        .filter(h => /^[a-z0-9_]{1,15}$/.test(h))
    )];
  },
};
