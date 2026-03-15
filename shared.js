const READER_MODE_ROOT_ATTRIBUTE = "data-reader-mode";
const SETTINGS_STORAGE_KEY = "readerModeSettings";

const MESSAGE_TYPES = {
  COMMAND: "reader-command",
  GET_STATE: "reader-get-state",
  STATE: "reader-state",
  APPLY_SETTINGS: "reader-apply-settings"
};

const COMMANDS = {
  TOGGLE: "toggle-reader-mode",
  INCREASE_TEXT_SIZE: "increase-text-size",
  DECREASE_TEXT_SIZE: "decrease-text-size",
  WIDEN_TEXT_COLUMN: "widen-text-column",
  NARROW_TEXT_COLUMN: "narrow-text-column",
  TOGGLE_SERIF_FONT: "toggle-serif-font",
  TOGGLE_MEDIA: "toggle-media",
  RESET_SETTINGS: "reset-reader-settings"
};

const DEFAULT_SETTINGS = {
  fontScale: 1,
  widthScale: 1,
  lineHeightScale: 1,
  serifFont: true,
  hideMedia: false,
  hideReferences: false,
  justifyText: false,
  theme: "system"
};

const SETTINGS_LIMITS = {
  fontScale: { min: 0.84, max: 1.48, step: 0.08 },
  widthScale: { min: 0.88, max: 1.52, step: 0.08 },
  lineHeightScale: { min: 0.9, max: 1.2, step: 0.05 }
};

function clampSettingValue(value, limits) {
  return Math.min(Math.max(value, limits.min), limits.max);
}

function roundToTwoDecimals(value) {
  return Math.round(value * 100) / 100;
}

function normalizeSettings(rawSettings = {}) {
  const settings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings
  };

  settings.fontScale = roundToTwoDecimals(
    clampSettingValue(Number.parseFloat(settings.fontScale) || DEFAULT_SETTINGS.fontScale, SETTINGS_LIMITS.fontScale)
  );
  settings.widthScale = roundToTwoDecimals(
    clampSettingValue(Number.parseFloat(settings.widthScale) || DEFAULT_SETTINGS.widthScale, SETTINGS_LIMITS.widthScale)
  );
  settings.lineHeightScale = roundToTwoDecimals(
    clampSettingValue(
      Number.parseFloat(settings.lineHeightScale) || DEFAULT_SETTINGS.lineHeightScale,
      SETTINGS_LIMITS.lineHeightScale
    )
  );
  settings.serifFont = Boolean(settings.serifFont);
  settings.hideMedia = Boolean(settings.hideMedia);
  settings.hideReferences = Boolean(settings.hideReferences);
  settings.justifyText = Boolean(settings.justifyText);
  settings.theme = ["system", "paper"].includes(settings.theme) ? settings.theme : DEFAULT_SETTINGS.theme;

  return settings;
}
