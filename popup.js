const state = {
  activeTabId: null,
  available: false,
  enabled: false,
  settings: normalizeSettings(DEFAULT_SETTINGS)
};

const elements = {
  toggleReader: document.getElementById("toggle-reader"),
  pageStatus: document.getElementById("page-status"),
  resetSettings: document.getElementById("reset-settings"),
  fontScale: document.getElementById("font-scale"),
  fontScaleValue: document.getElementById("font-scale-value"),
  lineHeightScale: document.getElementById("line-height-scale"),
  lineHeightScaleValue: document.getElementById("line-height-value"),
  widthScale: document.getElementById("width-scale"),
  widthScaleValue: document.getElementById("width-scale-value"),
  serifFont: document.getElementById("serif-font"),
  hideMedia: document.getElementById("hide-media"),
  hideReferences: document.getElementById("hide-references"),
  justifyText: document.getElementById("justify-text"),
  themeInputs: [...document.querySelectorAll('input[name="theme"]')]
};

initializePopup().catch(() => {
  elements.pageStatus.textContent = "Popup unavailable.";
});

async function initializePopup() {
  const storedSettings = await readStoredSettings();
  state.settings = storedSettings;
  renderSettings();
  bindEvents();
  await connectToCurrentTab();
}

function bindEvents() {
  elements.toggleReader.addEventListener("click", async () => {
    const response = await sendMessageToActiveTab({
      type: MESSAGE_TYPES.COMMAND,
      command: COMMANDS.TOGGLE
    });

    if (response?.available) {
      syncStateFromResponse(response);
      return;
    }

    renderStatus("Open a Wikipedia article to toggle reader mode.");
  });

  elements.resetSettings.addEventListener("click", async () => {
    state.settings = normalizeSettings(DEFAULT_SETTINGS);
    await persistSettings();
    await sendSettingsToActiveTab();
    renderSettings();
  });

  elements.fontScale.addEventListener("input", () => updateSettingsFromControls());
  elements.lineHeightScale.addEventListener("input", () => updateSettingsFromControls());
  elements.widthScale.addEventListener("input", () => updateSettingsFromControls());
  elements.serifFont.addEventListener("change", () => updateSettingsFromControls());
  elements.hideMedia.addEventListener("change", () => updateSettingsFromControls());
  elements.hideReferences.addEventListener("change", () => updateSettingsFromControls());
  elements.justifyText.addEventListener("change", () => updateSettingsFromControls());

  for (const themeInput of elements.themeInputs) {
    themeInput.addEventListener("change", () => updateSettingsFromControls());
  }
}

async function connectToCurrentTab() {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  state.activeTabId = activeTab?.id ?? null;

  if (!state.activeTabId) {
    renderStatus("No active tab.");
    return;
  }

  const response = await sendMessageToActiveTab({
    type: MESSAGE_TYPES.GET_STATE
  });

  if (!response?.available) {
    renderStatus("Open a desktop Wikipedia article to use reader mode.");
    return;
  }

  syncStateFromResponse(response);
}

function syncStateFromResponse(response) {
  state.available = Boolean(response.available);
  state.enabled = Boolean(response.enabled);
  state.settings = normalizeSettings(response.settings);
  renderSettings();
  renderStatus(state.enabled ? "Reader mode active on this tab." : "Reader mode ready on this tab.");
}

function renderSettings() {
  elements.fontScale.value = String(state.settings.fontScale);
  elements.lineHeightScale.value = String(state.settings.lineHeightScale);
  elements.widthScale.value = String(state.settings.widthScale);
  elements.serifFont.checked = state.settings.serifFont;
  elements.hideMedia.checked = state.settings.hideMedia;
  elements.hideReferences.checked = state.settings.hideReferences;
  elements.justifyText.checked = state.settings.justifyText;

  for (const themeInput of elements.themeInputs) {
    themeInput.checked = themeInput.value === state.settings.theme;
  }

  elements.fontScaleValue.textContent = `${Math.round(state.settings.fontScale * 100)}%`;
  elements.lineHeightScaleValue.textContent = `${Math.round(state.settings.lineHeightScale * 100)}%`;
  elements.widthScaleValue.textContent = `${Math.round(state.settings.widthScale * 100)}%`;
  elements.toggleReader.textContent = state.enabled ? "Disable reader mode" : "Enable reader mode";
}

function renderStatus(message) {
  elements.pageStatus.textContent = message;
}

async function updateSettingsFromControls() {
  state.settings = normalizeSettings({
    fontScale: Number.parseFloat(elements.fontScale.value),
    lineHeightScale: Number.parseFloat(elements.lineHeightScale.value),
    widthScale: Number.parseFloat(elements.widthScale.value),
    serifFont: elements.serifFont.checked,
    hideMedia: elements.hideMedia.checked,
    hideReferences: elements.hideReferences.checked,
    justifyText: elements.justifyText.checked,
    theme: elements.themeInputs.find((input) => input.checked)?.value ?? DEFAULT_SETTINGS.theme
  });

  renderSettings();
  await persistSettings();
  await sendSettingsToActiveTab();
}

function persistSettings() {
  return chrome.storage.local.set({
    [SETTINGS_STORAGE_KEY]: state.settings
  });
}

function readStoredSettings() {
  return chrome.storage.local
    .get({
      [SETTINGS_STORAGE_KEY]: DEFAULT_SETTINGS
    })
    .then((result) => normalizeSettings(result[SETTINGS_STORAGE_KEY]));
}

async function sendSettingsToActiveTab() {
  if (!state.activeTabId) {
    return;
  }

  const response = await sendMessageToActiveTab({
    type: MESSAGE_TYPES.APPLY_SETTINGS,
    settings: state.settings
  });

  if (response?.available) {
    syncStateFromResponse(response);
  }
}

function sendMessageToActiveTab(message) {
  if (!state.activeTabId) {
    return Promise.resolve(null);
  }

  return chrome.tabs.sendMessage(state.activeTabId, message).catch(() => null);
}
