/**
 * @OnlyCurrentDoc
 * ↑ 只要求「這一份試算表」的權限（授權畫面不會要你開放所有試算表）。
 *
 * 怪獸訓練紀錄 — 雲端存放（Google 試算表）
 * ------------------------------------------------------------
 * 放法：在這份試算表裡「擴充功能 → Apps Script」，把本檔整份貼上。
 * 部署：部署 → 新增部署作業 → 網頁應用程式；執行身分＝我、存取權＝任何人。
 *       之後改版用「管理部署作業 → 編輯 → 建立新版本」，網址才不會變。
 *
 * App 用 POST（Content-Type: text/plain，內容是 JSON）呼叫，避開瀏覽器的跨網域預檢。
 * 同步密碼：第一次呼叫帶來的密碼會成為密碼（只存加鹽雜湊，不存原文）。
 *           忘記密碼：專案設定 → 指令碼屬性，刪掉 PASS_HASH、PASS_SALT，下次輸入的就是新密碼。
 * 密碼連錯 10 次會鎖 15 分鐘（網址是公開的，防止有人一直猜）。
 */

var SHEET_NAME = 'sessions';
var HEAD = ['id', 'year', 'date', 'full_date', 'content', 'volume', 'created_at'];
/* 欄位格式：日期與內容一律「純文字」，否則 2026/12/29 會被試算表自動轉成日期、
   開頭是 = 的內容會被當成公式執行 */
var FORMATS = ['@', '0', '@', '@', '@', '0', '@'];
var MAX_CONTENT = 5000, MAX_BATCH = 500, MAX_FAILS = 10, LOCK_MS = 15 * 60 * 1000;

/* 可替換的相依（本機測試時換成假的） */
var DEPS = {
  hash: function (s) {
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
    return Utilities.base64Encode(bytes);
  },
  uuid: function () { return Utilities.getUuid(); },
  now: function () { return Date.now(); }
};

function doGet() {
  return out_({ ok: true, app: 'monster-train' });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ error: 'BAD_REQUEST' }); }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return out_({ error: 'BUSY' });
  try {
    return out_(handle_(req, sheetStore_(), propStore_()));
  } catch (err) {
    return out_({ error: 'SERVER', message: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ── 主要邏輯（不直接碰試算表，方便本機測試） ── */
function handle_(req, store, props) {
  req = req || {};
  var action = String(req.action || '');
  if (action === 'ping') return { ok: true, hasPass: !!props.get('PASS_HASH') };
  var auth = checkPass_(String(req.pass || ''), props);
  if (auth) return { error: auth };
  if (action === 'list') return { rows: listRows_(store) };
  if (action === 'insert') return { rows: insertRows_(store, req.rows) };
  if (action === 'delete') return { done: deleteRows_(store, req.items) };
  return { error: 'BAD_ACTION' };
}

function checkPass_(pass, props) {
  var now = DEPS.now();
  if (Number(props.get('FAIL_UNTIL') || 0) > now) return 'LOCKED';
  if (!props.get('PASS_HASH')) {
    if (pass.length < 4) return 'PASS_TOO_SHORT';
    var salt = DEPS.uuid();
    props.set('PASS_SALT', salt);
    props.set('PASS_HASH', DEPS.hash(salt + pass));
    return '';
  }
  if (DEPS.hash(props.get('PASS_SALT') + pass) === props.get('PASS_HASH')) {
    if (props.get('FAILS') && props.get('FAILS') !== '0') props.set('FAILS', '0');
    return '';
  }
  var f = Number(props.get('FAILS') || 0) + 1;
  if (f >= MAX_FAILS) { props.set('FAIL_UNTIL', String(now + LOCK_MS)); f = 0; }
  props.set('FAILS', String(f));
  return 'BAD_PASS';
}

/* 檢查一筆紀錄；格式不符回傳 null */
function cleanRow_(r) {
  r = r || {};
  var fd = String(r.full_date || '');
  var m = fd.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  var dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  var content = String(r.content == null ? '' : r.content).trim();
  if (!content || content.length > MAX_CONTENT) return null;
  var vol = Number(r.volume);
  if (!isFinite(vol) || vol < 0 || vol > 1e6) vol = 0;
  return { year: y, date: mo + '/' + d, full_date: fd, content: content, volume: Math.round(vol) };
}

function keyOf_(r) { return r.full_date + '|' + r.content; }

function listRows_(store) {
  return store.rows().map(function (r) {
    return { id: r.id, year: r.year, date: r.date, full_date: r.full_date, content: r.content, volume: r.volume };
  });
}

/* 新增；同一天同內容已存在就不重複寫（回傳既有的 id），所以重送、多台裝置同時上傳都安全 */
function insertRows_(store, rows) {
  var list = Array.isArray(rows) ? rows.slice(0, MAX_BATCH) : [];
  var existing = {};
  store.rows().forEach(function (r) { existing[keyOf_(r)] = r.id; });
  var out = [], add = [];
  list.forEach(function (x) {
    var c = cleanRow_(x);
    if (!c) return;
    var k = keyOf_(c);
    if (existing[k]) { out.push({ id: existing[k], full_date: c.full_date, content: c.content }); return; }
    c.id = DEPS.uuid();
    c.created_at = new Date(DEPS.now()).toISOString();
    existing[k] = c.id;
    add.push(c);
    out.push({ id: c.id, full_date: c.full_date, content: c.content });
  });
  if (add.length) store.append(add);
  return out;
}

/* 刪除；回傳已處理的 key（雲端本來就沒有的也算處理完成） */
function deleteRows_(store, items) {
  var want = {}, done = [];
  (Array.isArray(items) ? items.slice(0, MAX_BATCH) : []).forEach(function (x) {
    if (!x) return;
    var k = String(x.full_date || '') + '|' + String(x.content == null ? '' : x.content);
    if (!want[k]) { want[k] = 1; done.push(k); }
  });
  var idx = [];
  store.rows().forEach(function (r) { if (want[keyOf_(r)]) idx.push(r._i); });
  if (idx.length) store.removeIdx(idx);
  return done;
}

/* ── 試算表存取 ── */
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME, 0);
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), HEAD.length).setNumberFormats(
      Array.apply(null, Array(sh.getMaxRows())).map(function () { return FORMATS; }));
    sh.setColumnWidth(5, 520);
  }
  return sh;
}

function sheetStore_() {
  var sh = sheet_();
  var tz = Session.getScriptTimeZone();
  var cache = null;
  return {
    rows: function () {
      if (cache) return cache;
      var n = sh.getLastRow();
      if (n < 2) return (cache = []);
      var v = sh.getRange(2, 1, n - 1, HEAD.length).getValues();
      cache = [];
      v.forEach(function (r, i) {
        var o = { _i: i };
        HEAD.forEach(function (h, j) {
          var x = r[j];
          /* 有人在試算表裡手動改過、被轉成日期時還原成文字 */
          if (x instanceof Date) x = Utilities.formatDate(x, tz, h === 'date' ? 'M/d' : h === 'full_date' ? 'yyyy/MM/dd' : "yyyy-MM-dd'T'HH:mm:ss");
          o[h] = x;
        });
        o.full_date = String(o.full_date || '');
        o.content = String(o.content == null ? '' : o.content);
        if (o.full_date || o.content) cache.push(o);
      });
      return cache;
    },
    append: function (list) {
      var start = sh.getLastRow() + 1;
      var need = start + list.length - 1 - sh.getMaxRows();
      if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);   /* 超出表格列數時先加列，否則 getRange 會出錯 */
      var rng = sh.getRange(start, 1, list.length, HEAD.length);
      rng.setNumberFormats(list.map(function () { return FORMATS; }));
      rng.setValues(list.map(function (o) { return HEAD.map(function (h) { return o[h]; }); }));
      cache = null;
    },
    removeIdx: function (idx) {
      idx.slice().sort(function (a, b) { return b - a; }).forEach(function (i) { sh.deleteRow(i + 2); });
      cache = null;
    }
  };
}

function propStore_() {
  var p = PropertiesService.getScriptProperties();
  return {
    get: function (k) { return p.getProperty(k); },
    set: function (k, v) { p.setProperty(k, v); }
  };
}
