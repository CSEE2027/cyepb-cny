/**
 * 國清週線上叫號｜後端（Google Apps Script）
 *
 * 設定步驟：
 * 1. 到 script.google.com 新增專案，把這整份貼進 Code.gs。
 * 2. 專案設定 → 指令碼屬性 → 新增 STAFF_PIN，值是工作人員密碼（例如 4–6 位數字）。
 * 3. 部署 → 新增部署作業 → 類型選「網頁應用程式」
 *    執行身分：我；誰可以存取：所有人。
 * 4. 複製網頁應用程式網址，貼到 queue/index.html 最下方的 API = '' 裡。
 *
 * 民眾畫面用 GET 讀狀態；工作人員畫面用 POST 改狀態（要帶密碼）。
 * 狀態存在指令碼屬性 STATE，不需要試算表。
 */

var STATUSES = ['prep', 'open', 'full', 'done', 'stop'];
var DEFAULT_STATE = { calling: 0, status: 'prep', quota: 250, at: 0 };

function doGet() {
  return json_(readState_());
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ error: 'bad' }); }

  var pin = PropertiesService.getScriptProperties().getProperty('STAFF_PIN');
  if (!pin || String(body.pin || '') !== pin) return json_({ error: 'pin' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var s = readState_();
    switch (body.action) {
      case 'next':
        s.calling = Math.min(s.quota, s.calling + 1);
        if (s.status === 'prep') s.status = 'open';
        break;
      case 'prev':
        s.calling = Math.max(0, s.calling - 1);
        break;
      case 'reset':
        s.calling = 0;
        s.status = 'prep';
        break;
      case 'set':
        if (body.calling != null) s.calling = clampInt_(body.calling, 0, 999);
        if (body.quota != null) s.quota = clampInt_(body.quota, 1, 999);
        if (STATUSES.indexOf(body.status) >= 0) s.status = body.status;
        break;
      case 'check':
        return json_(s);
      default:
        return json_({ error: 'bad' });
    }
    s.at = Date.now();
    PropertiesService.getScriptProperties().setProperty('STATE', JSON.stringify(s));
    return json_(s);
  } finally {
    lock.releaseLock();
  }
}

function readState_() {
  var raw = PropertiesService.getScriptProperties().getProperty('STATE');
  var s = {};
  try { s = raw ? JSON.parse(raw) : {}; } catch (err) { s = {}; }
  return {
    calling: clampInt_(s.calling != null ? s.calling : DEFAULT_STATE.calling, 0, 999),
    status: STATUSES.indexOf(s.status) >= 0 ? s.status : DEFAULT_STATE.status,
    quota: clampInt_(s.quota != null ? s.quota : DEFAULT_STATE.quota, 1, 999),
    at: Number(s.at) || 0
  };
}

function clampInt_(v, min, max) {
  var n = parseInt(v, 10);
  if (isNaN(n)) n = min;
  return Math.max(min, Math.min(max, n));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
