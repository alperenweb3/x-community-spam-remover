# X Community Spam Remover

A Chrome extension (Manifest V3) that helps X (Twitter) Community moderators get rid of crypto listing spam. It scans posts in your Community feed, flags the ones that match your spam patterns, and adds a **one-click ban button** that runs X's whole "Ban from Community" flow for you.

## Features

- **Spam detection with regex**: every post on the page is checked against a list of regular expressions you can edit.
- **Highlighting**: matching posts get a red stripe and a light red background, so they stand out while you scroll.
- **Whitelist**: posts from accounts you list (your mods, trusted members) are never flagged.
- **One-click ban**: posts that match get a red 🚫 button in their action bar (next to reply / repost / like). One click opens the post menu, chooses *Ban from Community*, picks the *Keep posts on topic* reason and confirms.
- **Queued bans**: you can click several ban buttons quickly. They are queued and run one at a time, with a 2-second pause between them, so the UI doesn't get overwhelmed.
- **Status on the button**: dimmed while queued, a spinner while the ban runs, a green check when it's done (the post is also faded), and a reset with a "try again" tooltip if it fails.
- **Ban counter & recent bans**: the popup shows the total number of bans and a list of the last 50 banned accounts with links to their posts. Both can be reset.
- **Live settings**: turning the extension on or off, or changing patterns or the whitelist, updates the page immediately, no reload needed.
- **Settings editor**: edit patterns (each line is checked as a valid regex), the whitelist and your Community URL in the popup.
- **Go to Community** shortcut that opens the Community URL you set.
- Settings are saved with `chrome.storage.sync`, so they follow your Chrome profile.

## Default spam patterns

These target "vote for X to get listed on Moonshot" style spam:

```
moonshot\.com/vote/
vote for .{1,60} to get listed on moonshot
get listed on moonshot
\.pump\b.*moonshot
```

Matching is case-insensitive and runs on the full text of the post.

## Installation

1. Clone or download this repository:
   ```bash
   git clone https://github.com/alperenweb3/x-community-spam-remover.git
   ```
2. Open `chrome://extensions` in Chrome (or another Chromium-based browser).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the project folder.
5. Pin the extension so it's easy to reach.

## Usage

1. Log in to X with an account that is a **moderator or admin** of the Community.
2. Open the extension popup and turn on **Highlight spam & show ban button**.
3. Click **Go to Community**, or open your Community yourself.
4. Scroll the feed. Posts that match get the red ban button.
5. Click the button on each spam post. The extension takes care of the rest.

To change what counts as spam, edit the patterns in the popup (one regex per line) and click **Save settings**. The page is re-scanned right away. You can also trigger a re-scan from the DevTools console with `__srRescan()`.

## Configuration

Spam patterns, the whitelist and the Community URL are set in the popup. Everything else lives in code:

| What | Where |
| --- | --- |
| Default Community URL | `DEFAULT_COMMUNITY_URL` in `defaults.js` |
| Default spam patterns | `DEFAULT_PATTERNS` in `defaults.js` |
| Number of recent bans kept | `LOG_LIMIT` in `defaults.js` |
| Delay between queued bans | `await sleep(2000)` in `drainQueue()` in `content.js` |
| Ban reason | `'Keep posts on topic'` in `processArticle()` in `content.js` |

## How it works

```
content.js
 ├─ MutationObserver ──> scan()  checks each new article[data-testid="tweet"] once
 ├─ isSpam()                     skips whitelisted authors, tests the text against pre-compiled regexes
 ├─ injectBanButton()            highlights the post, adds the button to its [role="group"] action bar
 ├─ storage.onChanged ──> resetAndRescan()   applies new settings to the page right away
 └─ drainQueue() ──> processArticle()
        caret menu ──> /remove_community_member/ link
        ──> "Keep posts on topic" ──> "Done" ──> counter +1, recent-bans log
```

The button goes in the bottom action bar on purpose: the top-right area where the caret menu sits uses `overflow: hidden` and would cut off injected elements.

## Project structure

```
├── manifest.json   # MV3 manifest: permissions, content scripts, popup
├── defaults.js     # Shared storage keys, default patterns and helpers
├── content.js      # Detection, highlighting, button injection and the ban automation on x.com
├── popup.html      # Popup UI: toggle, counter, settings, recent bans
└── popup.js        # Popup logic and storage
```

## Permissions

- `storage`: saves your settings (synced) and the recent-bans list (local only).
- `tabs`: lets "Go to Community" open the Community in the current tab.
- Host access to `x.com` and `twitter.com`: needed to run the content script there.

The extension collects no data and makes no network requests of its own. Everything runs in your browser through X's normal UI.

## Limitations

- It depends on X's current markup (`data-testid` attributes, button labels such as *Keep posts on topic* and *Done*, the `h2#modal-header` heading). If X changes its UI, the selectors in `content.js` may need updating.
- Button labels are matched in English, so the X interface should be set to English.
- Bans happen only when you click. Nothing is banned automatically, so you always get to confirm a match first.

## Disclaimer

This is an unofficial tool and is not affiliated with X Corp. Automating actions on X may be subject to X's Terms of Service. Use it responsibly and only in Communities you moderate.
