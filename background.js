/**
 * Suncrown (烈日王城) MV3 Background Service Worker (mod v0.0.1)
 * 1) 游戏标签页加载时注入 main.bundle.js：优先用浏览器内更新存下的新版代码（chrome.storage.local
 *    的 bundleCode/bundleVersion，且版本高于 manifest 时），否则用扩展自带文件；
 * 2) 浏览器内点更新：从 github.com/nuiqyng/suncrown-helper-mod 拉 version.json 比对，
 *    有新版则下载根目录 main.bundle.js 存入 storage，面板刷新页面后生效；
 * 3) 点击插件图标时展开/收起当前游戏标签页的控制面板；若未打开游戏则自动打开。
 */
const TARGET_URL = 'https://suncrown.tapegame.org/';
const TARGET_PATTERN = 'https://suncrown.tapegame.org/*';
const REPO_SLUG = 'nuiqyng/suncrown-helper-mod'; // mod v0.0.1：自更新源为用户自己的仓库
const UPDATE_FEEDS = [
  `https://raw.githubusercontent.com/${REPO_SLUG}/main/version.json`,
  `https://cdn.jsdelivr.net/gh/${REPO_SLUG}@main/version.json`,
  `https://fastly.jsdelivr.net/gh/${REPO_SLUG}@main/version.json`
];
const BUNDLE_FEEDS = [
  `https://raw.githubusercontent.com/${REPO_SLUG}/main/main.bundle.js`,
  `https://cdn.jsdelivr.net/gh/${REPO_SLUG}@main/main.bundle.js`,
  `https://fastly.jsdelivr.net/gh/${REPO_SLUG}@main/main.bundle.js`
];
const RELEASE_PAGE_FALLBACK = `https://github.com/${REPO_SLUG}/releases/latest`;
const ALLOWED_URL_PREFIXES = [
  `https://github.com/${REPO_SLUG}/`,
  `https://cdn.jsdelivr.net/gh/${REPO_SLUG}`,
  `https://fastly.jsdelivr.net/gh/${REPO_SLUG}`
];
const UPDATE_STORAGE_KEY = 'sc_update_info_v1';
const UPDATE_ALARM_NAME = 'sc_check_update';

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  }
  return 0;
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !data.version) throw new Error('invalid payload');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function getStoredBundle() {
  try {
    const data = await chrome.storage.local.get(['bundleCode', 'bundleVersion']);
    return {
      bundleCode: typeof data?.bundleCode === 'string' && data.bundleCode ? data.bundleCode : '',
      bundleVersion: String(data?.bundleVersion || '')
    };
  } catch {
    return { bundleCode: '', bundleVersion: '' };
  }
}

// 当前生效版本 = manifest 版本与已下载 bundle 版本取高者（防手动装新版后被旧存储代码覆盖）
async function getEffectiveVersion() {
  const manifestVersion = chrome.runtime.getManifest().version || '0.0.0';
  const { bundleVersion } = await getStoredBundle();
  return bundleVersion && compareSemver(bundleVersion, manifestVersion) > 0 ? bundleVersion : manifestVersion;
}

async function broadcastToGameTabs(message) {
  try {
    const tabs = await chrome.tabs.query({ url: TARGET_PATTERN });
    for (const tab of tabs) {
      if (tab && tab.id != null) {
        chrome.tabs.sendMessage(tab.id, message, () => {
          void chrome.runtime.lastError;
        });
      }
    }
  } catch {}
}

async function checkForUpdates(manual = false) {
  // mod v0.0.1：从用户仓库检查更新；manual（面板点更新）且有新版时下载 bundle 存入 storage，
  // 面板收到 updated 后刷新页面，background 注入时优先用存储的新版代码。
  const localVersion = await getEffectiveVersion();
  let info = {
    ok: true,
    manual,
    localVersion,
    remoteVersion: localVersion,
    hasUpdate: false,
    updated: false,
    notes: '',
    releasedAt: '',
    downloadUrl: '',
    releasePage: RELEASE_PAGE_FALLBACK,
    checkedAt: Date.now()
  };
  try {
    let remote = null;
    let lastErr = null;
    for (const feed of UPDATE_FEEDS) {
      try {
        remote = await fetchJsonWithTimeout(feed);
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!remote) throw lastErr || new Error('version fetch failed');
    info.remoteVersion = String(remote.version);
    info.notes = String(remote.notes || '');
    info.hasUpdate = compareSemver(info.remoteVersion, localVersion) > 0;
    if (manual && info.hasUpdate) {
      let code = '';
      let bundleErr = null;
      for (const feed of BUNDLE_FEEDS) {
        try {
          code = await fetchTextWithTimeout(feed);
          if (code && code.length > 10000) break;
          bundleErr = new Error('bundle too small');
          code = '';
        } catch (err) {
          bundleErr = err;
          code = '';
        }
      }
      if (!code) throw bundleErr || new Error('bundle fetch failed');
      if (!code.includes('__SC_EXT_VERSION__') || !code.includes(info.remoteVersion)) {
        throw new Error('bundle version mismatch');
      }
      await chrome.storage.local.set({ bundleCode: code, bundleVersion: info.remoteVersion });
      info.updated = true;
      info.localVersion = info.remoteVersion;
    }
  } catch (err) {
    info = { ...info, ok: false, error: err?.message || 'net_err' };
  }
  try {
    await chrome.storage.local.set({ [UPDATE_STORAGE_KEY]: info });
  } catch {}
  if (!manual) await broadcastToGameTabs({ type: 'SC_UPDATE_INFO', info });
  return info;
}

async function injectBundle(tabId) {
  const manifestVersion = chrome.runtime.getManifest().version || '0.0.0';
  const { bundleCode, bundleVersion } = await getStoredBundle();
  if (bundleCode && bundleVersion && compareSemver(bundleVersion, manifestVersion) > 0) {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: (code) => { (0, eval)(code); },
      args: [bundleCode]
    });
  } else {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['main.bundle.js'],
      world: 'MAIN'
    });
  }
}

async function hotReloadTab(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-bridge.js'],
      world: 'ISOLATED'
    });
    await injectBundle(tabId);
    return true;
  } catch {
    return false;
  }
}

async function hotReloadAllGameTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: TARGET_PATTERN });
    for (const tab of tabs) {
      if (tab && tab.id != null) {
        await hotReloadTab(tab.id);
      }
    }
  } catch {}
}

function ensureUpdateAlarm() {
  // mod v0.0.1：更新由用户在面板点击触发，不做周期检查；清掉旧版可能残留的 alarm
  try {
    chrome.alarms?.clear(UPDATE_ALARM_NAME);
  } catch {}
}

// mod v0.0.1：main.bundle.js 不再走 manifest content_scripts，改由 background 在页面加载时注入
// （存储的新版代码优先）。同一标签页同 URL 3 秒内只注入一次，防 onUpdated 多次触发重复注入；
// bundle 自身另有热重载 dispose 逻辑兜底。
const lastInjectByTab = new Map();
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'loading') return;
  const url = changeInfo.url || tab?.url || '';
  if (!url.startsWith(TARGET_URL)) return;
  const now = Date.now();
  const prev = lastInjectByTab.get(tabId);
  if (prev && prev.url === url && now - prev.at < 3000) return;
  lastInjectByTab.set(tabId, { url, at: now });
  (async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await injectBundle(tabId);
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  })();
});
chrome.tabs.onRemoved.addListener((tabId) => {
  lastInjectByTab.delete(tabId);
});

chrome.runtime.onInstalled.addListener(async () => {
  ensureUpdateAlarm();
  await hotReloadAllGameTabs();
  checkForUpdates(false);
});

chrome.runtime.onStartup.addListener(() => {
  ensureUpdateAlarm();
  checkForUpdates(false);
});

// 支持由本地监控台触发 chrome.runtime.reload() 后自动免刷新热注入最新脚本到大号标签页
chrome.storage.local.get('sc_pending_hot_reload', async (res) => {
  if (chrome.runtime.lastError || !res?.sc_pending_hot_reload) return;
  try {
    await chrome.storage.local.remove('sc_pending_hot_reload');
    await hotReloadAllGameTabs();
  } catch {}
});

chrome.alarms?.onAlarm.addListener((alarm) => {
  if (alarm?.name === UPDATE_ALARM_NAME) {
    checkForUpdates(false);
  }
});

const LAN_REPORT_RE = /^https?:\/\/(127\.0\.0\.1|localhost|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?\/api\/(report|boss\/(sync|claim|release))$/i;

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'SC_CHECK_UPDATE') {
    checkForUpdates(Boolean(msg.manual)).then((info) => sendResponse(info));
    return true;
  }
  if (msg.type === 'SC_OPEN_URL' && typeof msg.url === 'string' && ALLOWED_URL_PREFIXES.some((p) => msg.url.startsWith(p))) {
    chrome.tabs.create({ url: msg.url });
    sendResponse({ ok: true });
    return;
  }
  if (msg.type === 'SC_BOSS_BROKER' && typeof msg.url === 'string' && LAN_REPORT_RE.test(msg.url.trim())) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    fetch(msg.url.trim(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(msg.payload || {}),
      signal: ctrl.signal
    })
      .then((r) => r.json())
      .then((data) => {
        clearTimeout(timer);
        sendResponse({ ok: true, data });
      })
      .catch((err) => {
        clearTimeout(timer);
        sendResponse({ ok: false, error: err?.message || 'net_err' });
      });
    return true;
  }
  if (msg.type === 'SC_MONITOR_REPORT' && typeof msg.url === 'string' && LAN_REPORT_RE.test(msg.url.trim())) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    fetch(msg.url.trim(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(msg.payload || {}),
      signal: ctrl.signal
    })
      .then((r) => r.json())
      .then((data) => {
        clearTimeout(timer);
        const cmds = Array.isArray(data?.commands) ? data.commands : [];
        const wantsReload = cmds.some((c) => c && c.action === 'reloadExtension');
        const passCmds = cmds.filter((c) => c && c.action !== 'reloadExtension');
        sendResponse({ ok: true, commands: passCmds });
        if (wantsReload) {
          chrome.storage.local.set({ sc_pending_hot_reload: true }, () => {
            setTimeout(() => {
              try {
                chrome.runtime.reload();
              } catch {}
            }, 150);
          });
        }
      })
      .catch((err) => {
        clearTimeout(timer);
        sendResponse({ ok: false, error: err?.message || 'net_err' });
      });
    return true;
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  const sendToggleOrHotReload = async (tabId) => {
    chrome.tabs.sendMessage(tabId, { type: 'SC_TOGGLE_SIDEBAR' }, async () => {
      if (chrome.runtime.lastError) {
        await hotReloadTab(tabId);
      }
    });
  };

  if (tab && tab.id && tab.url && tab.url.startsWith(TARGET_URL)) {
    await sendToggleOrHotReload(tab.id);
    return;
  }

  const tabs = await chrome.tabs.query({ url: TARGET_PATTERN });
  if (tabs.length > 0) {
    const t = tabs[0];
    await chrome.tabs.update(t.id, { active: true });
    if (t.windowId != null) await chrome.windows.update(t.windowId, { focused: true });
    await sendToggleOrHotReload(t.id);
  } else {
    await chrome.tabs.create({ url: TARGET_URL });
  }
});
