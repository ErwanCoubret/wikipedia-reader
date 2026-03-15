importScripts("shared.js");

// The worker only relays keyboard commands to the current tab.
chrome.commands.onCommand.addListener(async (command) => {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!activeTab?.id || !activeTab.url?.includes("wikipedia.org")) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(activeTab.id, {
      type: MESSAGE_TYPES.COMMAND,
      command
    });
  } catch (error) {
    // Ignore pages where the content script is not ready yet.
  }
});
