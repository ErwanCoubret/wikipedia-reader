const STYLE_ELEMENT_ID = "wikipedia-reader-mode-style";
const TOAST_ELEMENT_ID = "wikipedia-reader-mode-toast";

let currentSettings = normalizeSettings(DEFAULT_SETTINGS);

initializeReaderMode().catch(() => {
  // Ignore startup failures so the page remains untouched if Chrome APIs are unavailable.
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message?.type) {
    return;
  }

  if (message.type === MESSAGE_TYPES.GET_STATE) {
    sendResponse(getStatePayload());
    return;
  }

  if (!isDesktopWikipediaArticle()) {
    sendResponse?.(getStatePayload());
    return;
  }

  if (message.type === MESSAGE_TYPES.COMMAND) {
    ensureReaderStyles();
    handleCommand(message.command);
    sendResponse?.(getStatePayload());
    return;
  }

  if (message.type === MESSAGE_TYPES.APPLY_SETTINGS) {
    currentSettings = normalizeSettings(message.settings);
    ensureReaderStyles();
    applySettings();

    if (message.ensureEnabled) {
      ensureReaderModeEnabled();
    }

    sendResponse?.(getStatePayload());
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes[SETTINGS_STORAGE_KEY]) {
    return;
  }

  currentSettings = normalizeSettings(changes[SETTINGS_STORAGE_KEY].newValue);

  if (!isDesktopWikipediaArticle()) {
    return;
  }

  ensureReaderStyles();
  applySettings();
});

// Local page shortcuts remain available even on AZERTY layouts.
document.addEventListener("keydown", (event) => {
  if (!isReaderModeEnabled() || shouldIgnoreKeyboardShortcut(event)) {
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    handleCommand(COMMANDS.NARROW_TEXT_COLUMN);
    return;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    handleCommand(COMMANDS.WIDEN_TEXT_COLUMN);
    return;
  }

  if (event.key.toLowerCase() === "m") {
    event.preventDefault();
    handleCommand(COMMANDS.TOGGLE_MEDIA);
    return;
  }

  if (event.key === "0") {
    event.preventDefault();
    handleCommand(COMMANDS.RESET_SETTINGS);
  }
});

async function initializeReaderMode() {
  currentSettings = await readStoredSettings();

  if (!isDesktopWikipediaArticle()) {
    return;
  }

  ensureReaderStyles();
  applySettings();
}

function isDesktopWikipediaArticle() {
  return Boolean(document.querySelector(".mw-parser-output"));
}

function getStatePayload() {
  return {
    type: MESSAGE_TYPES.STATE,
    available: isDesktopWikipediaArticle(),
    enabled: isReaderModeEnabled(),
    settings: currentSettings
  };
}

function handleCommand(command) {
  switch (command) {
    case COMMANDS.TOGGLE:
      toggleReaderMode();
      break;
    case COMMANDS.INCREASE_TEXT_SIZE:
      updateNumericSetting("fontScale", SETTINGS_LIMITS.fontScale.step, "Text");
      break;
    case COMMANDS.DECREASE_TEXT_SIZE:
      updateNumericSetting("fontScale", -SETTINGS_LIMITS.fontScale.step, "Text");
      break;
    case COMMANDS.WIDEN_TEXT_COLUMN:
      updateNumericSetting("widthScale", SETTINGS_LIMITS.widthScale.step, "Width");
      break;
    case COMMANDS.NARROW_TEXT_COLUMN:
      updateNumericSetting("widthScale", -SETTINGS_LIMITS.widthScale.step, "Width");
      break;
    case COMMANDS.TOGGLE_SERIF_FONT:
      toggleBooleanSetting("serifFont", "Font");
      break;
    case COMMANDS.TOGGLE_MEDIA:
      toggleBooleanSetting("hideMedia", "Media");
      break;
    case COMMANDS.RESET_SETTINGS:
      resetSettings();
      break;
    default:
      break;
  }
}

function ensureReaderStyles() {
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    return;
  }

  const styleElement = document.createElement("style");
  styleElement.id = STYLE_ELEMENT_ID;
  styleElement.textContent = READER_MODE_CSS;
  document.head.append(styleElement);
}

function toggleReaderMode() {
  if (isReaderModeEnabled()) {
    document.documentElement.removeAttribute(READER_MODE_ROOT_ATTRIBUTE);
    showToast("Reader mode off");
    return;
  }

  applySettings();
  ensureReaderModeEnabled();
  showToast("Reader mode on");
}

function isReaderModeEnabled() {
  return document.documentElement.getAttribute(READER_MODE_ROOT_ATTRIBUTE) === "on";
}

function updateNumericSetting(key, delta, label) {
  const limits = SETTINGS_LIMITS[key];
  const nextValue = roundToTwoDecimals(clampSettingValue(currentSettings[key] + delta, limits));

  currentSettings = normalizeSettings({
    ...currentSettings,
    [key]: nextValue
  });

  persistSettings();
  applySettings();
  ensureReaderModeEnabled();
  showToast(`${label}: ${Math.round(nextValue * 100)}%`);
}

function toggleBooleanSetting(key, label) {
  currentSettings = normalizeSettings({
    ...currentSettings,
    [key]: !currentSettings[key]
  });

  persistSettings();
  applySettings();
  ensureReaderModeEnabled();
  showToast(`${label}: ${currentSettings[key] ? "on" : "off"}`);
}

function resetSettings() {
  currentSettings = normalizeSettings(DEFAULT_SETTINGS);
  persistSettings();
  applySettings();
  ensureReaderModeEnabled();
  showToast("Reader settings reset");
}

function ensureReaderModeEnabled() {
  if (!isReaderModeEnabled()) {
    document.documentElement.setAttribute(READER_MODE_ROOT_ATTRIBUTE, "on");
  }
}

function applySettings() {
  const rootStyle = document.documentElement.style;
  const themePalette = getThemePalette(currentSettings.theme);
  const textWidth = roundToTwoDecimals(60 * currentSettings.widthScale);
  const fontSize = roundToTwoDecimals(1.1 * currentSettings.fontScale);
  const lineHeight = roundToTwoDecimals(1.78 * currentSettings.lineHeightScale);

  rootStyle.setProperty("--reader-text-max-width", `${textWidth}rem`);
  rootStyle.setProperty("--reader-font-size", `${fontSize}rem`);
  rootStyle.setProperty("--reader-line-height", String(lineHeight));
  rootStyle.setProperty(
    "--reader-font-family",
    currentSettings.serifFont
      ? '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif'
      : 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  );
  rootStyle.setProperty("--reader-page-background", themePalette.background);
  rootStyle.setProperty("--reader-ink", themePalette.ink);
  rootStyle.setProperty("--reader-muted-ink", themePalette.mutedInk);
  rootStyle.setProperty("--reader-accent", themePalette.accent);
  rootStyle.setProperty("--reader-surface", themePalette.surface);

  document.documentElement.setAttribute("data-reader-hide-media", currentSettings.hideMedia ? "on" : "off");
  document.documentElement.setAttribute("data-reader-hide-references", currentSettings.hideReferences ? "on" : "off");
  document.documentElement.setAttribute("data-reader-justify-text", currentSettings.justifyText ? "on" : "off");
}

function getThemePalette(theme) {
  if (theme === "paper") {
    return {
      background: "#f5f0e4",
      surface: "#f5f0e4",
      ink: "#201b14",
      mutedInk: "#6d6556",
      accent: "#6e5221"
    };
  }

  return {
    background: "Canvas",
    surface: "Canvas",
    ink: "CanvasText",
    mutedInk: "GrayText",
    accent: "LinkText"
  };
}

function persistSettings() {
  chrome.storage.local.set({
    [SETTINGS_STORAGE_KEY]: currentSettings
  });
}

function readStoredSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      {
        [SETTINGS_STORAGE_KEY]: DEFAULT_SETTINGS
      },
      (result) => {
        resolve(normalizeSettings(result[SETTINGS_STORAGE_KEY]));
      }
    );
  });
}

function showToast(message) {
  let toastElement = document.getElementById(TOAST_ELEMENT_ID);

  if (!toastElement) {
    toastElement = document.createElement("div");
    toastElement.id = TOAST_ELEMENT_ID;
    document.body.append(toastElement);
  }

  toastElement.textContent = message;
  toastElement.setAttribute("data-visible", "true");

  window.clearTimeout(showToast.hideTimeoutId);
  showToast.hideTimeoutId = window.setTimeout(() => {
    toastElement.setAttribute("data-visible", "false");
  }, 1400);
}

function shouldIgnoreKeyboardShortcut(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return true;
  }

  const target = event.target;

  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

const READER_MODE_CSS = `
:root {
  --reader-text-max-width: 60rem;
  --reader-font-size: 1.1rem;
  --reader-line-height: 1.78;
  --reader-font-family: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif;
  --reader-page-background: Canvas;
  --reader-surface: Canvas;
  --reader-ink: CanvasText;
  --reader-muted-ink: GrayText;
  --reader-accent: LinkText;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] body {
  background: var(--reader-page-background) !important;
  color: var(--reader-ink) !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"],
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] body,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-page-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-content-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-page-container-inner,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body-before-content,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body-after-content,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-column-start,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-column-end,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-sitenotice-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-page-titlebar,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-page-titlebar-container {
  background: var(--reader-page-background) !important;
  background-color: var(--reader-page-background) !important;
  color: var(--reader-ink) !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-header-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-sticky-header,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-page-toolbar,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-page-toolbar-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-main-menu-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-main-menu-landmark,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-toc-landmark,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-toc-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-appearance-landmark,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-appearance-pinned-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-column-start,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-column-end,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body-before-content,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body-after-content,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #vector-main-menu-dropdown,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #vector-main-menu,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #vector-toc,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #vector-appearance-pinned-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #p-search,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #p-views,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #p-cactions,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #left-navigation,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #right-navigation,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #mw-head,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-indicators,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .shortdescription,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .ambox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .cmbox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .fmbox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .ombox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .tmbox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .stub,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .metadata,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .navbox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vertical-navbox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .infobox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .sidebar,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .sistersitebox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .catlinks,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #footer,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-footer,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-editsection,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-editsection-like,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #ca-edit,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #ca-viewsource {
  display: none !important;
}

/* Flatten the Vector layout so the text column can be centered on its own. */
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-page-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-content-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-page-container-inner,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-sitenotice-container,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-page-titlebar,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-page-titlebar-container {
  display: block !important;
  width: 100% !important;
  max-width: none !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  box-sizing: border-box !important;
  grid-template-columns: none !important;
  grid-template-areas: none !important;
  grid-column: auto !important;
  flex: none !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #content,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-body,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body {
  display: block !important;
  width: 100% !important;
  max-width: none !important;
  margin: 0 auto 3rem !important;
  padding: 1.5rem 0 3rem !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  box-sizing: border-box !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .firstHeading,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #firstHeading,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #bodyContent,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-body-content,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #mw-content-text,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-content-ltr,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output {
  display: block !important;
  width: calc(100% - 2rem) !important;
  max-width: var(--reader-text-max-width) !important;
  margin: 0 auto !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
  box-sizing: border-box !important;
  float: none !important;
  clear: both !important;
  inset: auto !important;
  transform: none !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .firstHeading,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #firstHeading {
  padding-top: 0.4rem !important;
  margin-bottom: 1rem !important;
  font-size: clamp(2rem, 4vw, 2.9rem) !important;
  line-height: 1.08 !important;
  color: var(--reader-ink) !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output {
  font-family: var(--reader-font-family) !important;
  font-size: var(--reader-font-size) !important;
  line-height: var(--reader-line-height) !important;
  color: var(--reader-ink) !important;
  text-wrap: pretty;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output p,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output li,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output blockquote,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output dl,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output ul,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output ol,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output table.wikitable,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output pre {
  width: calc(100% - 2rem) !important;
  max-width: var(--reader-text-max-width) !important;
  margin-left: auto !important;
  margin-right: auto !important;
  box-sizing: border-box !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-justify-text="on"] .mw-parser-output p,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-justify-text="on"] .mw-parser-output li {
  text-align: justify !important;
  text-justify: inter-word !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output h2,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output h3,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output h4 {
  width: calc(100% - 2rem) !important;
  max-width: var(--reader-text-max-width) !important;
  margin: 2.4rem auto 0.85rem !important;
  color: var(--reader-ink) !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output a {
  color: var(--reader-accent) !important;
  text-underline-offset: 0.18em;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output .thumb,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output figure,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output img,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output video {
  max-width: 100% !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output .thumb,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output figure {
  width: min(100%, calc(var(--reader-text-max-width) + 8rem)) !important;
  max-width: calc(var(--reader-text-max-width) + 8rem) !important;
  float: none !important;
  clear: both !important;
  margin: 2rem auto !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output table:not(.wikitable) {
  display: none !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-media="on"] .mw-parser-output .thumb,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-media="on"] .mw-parser-output figure:not(.mwe-math-element),
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-media="on"] .mw-parser-output .gallery,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-media="on"] .mw-parser-output .gallerybox,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-media="on"] .mw-parser-output video,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-media="on"] .mw-parser-output audio,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-media="on"] .mw-parser-output img:not(.mwe-math-fallback-image-inline):not(.mwe-math-fallback-image-display):not(.tex):not([alt*="{\\displaystyle"]) {
  display: none !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .reference,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] sup.reference,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] sup.noprint,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] sup.Inline-Template,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .Inline-Template,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .reference-needed {
  opacity: 0.68 !important;
}

html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] .reference,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] sup.reference,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] sup.noprint,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] sup.Inline-Template,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] .Inline-Template,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] .reference-needed,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] .references,
html[${READER_MODE_ROOT_ATTRIBUTE}="on"][data-reader-hide-references="on"] .reflist {
  display: none !important;
}

#${TOAST_ELEMENT_ID} {
  position: fixed;
  right: 1.25rem;
  bottom: 1.25rem;
  z-index: 2147483647;
  padding: 0.75rem 0.95rem;
  border-radius: 999px;
  background: rgba(20, 20, 20, 0.86);
  color: #f7f4eb;
  font: 600 0.9rem/1 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  letter-spacing: 0.01em;
  opacity: 0;
  transform: translateY(8px);
  pointer-events: none;
  transition: opacity 140ms ease, transform 140ms ease;
}

#${TOAST_ELEMENT_ID}[data-visible="true"] {
  opacity: 1;
  transform: translateY(0);
}

@media (max-width: 900px) {
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #content,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-body,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .vector-body {
    width: 100% !important;
    margin: 0 auto 2rem !important;
    padding: 1rem 0 2rem !important;
  }

  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .firstHeading,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #firstHeading,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #bodyContent,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-body-content,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] #mw-content-text,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-content-ltr,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output p,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output li,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output blockquote,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output dl,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output ul,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output ol,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output table.wikitable,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output pre,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output h2,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output h3,
  html[${READER_MODE_ROOT_ATTRIBUTE}="on"] .mw-parser-output h4 {
    width: calc(100% - 2rem) !important;
    max-width: calc(100% - 2rem) !important;
  }
}
`;
