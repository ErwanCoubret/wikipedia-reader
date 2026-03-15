# Wikipedia Reader Mode

Chrome extension Manifest V3 that toggles a distraction-free reading mode on desktop Wikipedia pages.

![banner](./public/image.png)

## Load the extension

1. Open `chrome://extensions`.
2. Enable `Developer mode`.
3. Click `Load unpacked`.
4. Select this folder: `/home/erwan/Documents/PROJETS/wikipedia-reader`.
5. If the extension was already loaded, click `Reload` after changes.

## Configure the shortcuts

1. Open `chrome://extensions/shortcuts`.
2. Find `Wikipedia Reader Mode`.
3. Keep the defaults or assign your own shortcuts.

Chrome shortcuts:

- `Ctrl+Shift+Y`: toggle reader mode
- `Ctrl+Shift+.`: increase text size
- `Ctrl+Shift+,`: decrease text size
- `Ctrl+Shift+S`: toggle serif reading font

Reader-mode page shortcuts:

- `Right Arrow`: widen the text column
- `Left Arrow`: narrow the text column
- `m`: show or hide media blocks
- `0`: reset reader settings

## What it does

- Works on `https://*.wikipedia.org/*`.
- Toggles reader mode only for the current tab.
- Hides the header, search, left table of contents, appearance panel, edit actions, right-side infoboxes, maintenance boxes, and footer/navigation blocks.
- Removes section edit links such as `modifier | modifier le code`.
- Re-centers the article in a dedicated reading shell and adjusts the real text column width, not only the outer container.
- Adds a popup UI to control text size, line height, the real text column width, font family, theme, media visibility, references visibility, and paragraph justification.

## Quick test

1. Open any desktop Wikipedia article.
2. Press the extension shortcut once to enable reader mode.
3. Try the other shortcuts to tune the article for long-form reading.
4. Click the extension button to open the control panel and tweak the reading layout.
5. Press the main shortcut again to restore the original page.
