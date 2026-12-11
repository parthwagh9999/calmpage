// CalmPage — On-Demand Reader Toggle
function flashBlockedBadge(tabId) {
  chrome.action.setBadgeBackgroundColor({ color: "#EF4444", tabId }).catch(() => {});
  chrome.action.setBadgeText({ text: "!", tabId }).catch(() => {});
  setTimeout(() => {
    chrome.action.setBadgeText({ text: "", tabId }).catch(() => {});
  }, 1800);
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id || !tab.url || !/^https?:/i.test(tab.url)) {
    if (tab?.id) flashBlockedBadge(tab.id);
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content/reader_studio.js"]
    });
  } catch {
    flashBlockedBadge(tab.id);
  }
});
