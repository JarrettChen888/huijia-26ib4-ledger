/* 26IB-4 班费账本 — 记账台 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var DRAFT_KEY = 'hj26ib4:ledger:draft';
  var TOK_KEY = 'hj26ib4:ledger:token';
  var UNLOCK_KEY = 'hj26ib4:ledger:unlocked';

  var server = null;   // 线上版本
  var data = null;     // 当前编辑版本
  var inbox = { items: [] };   // 出纳提交的待确认
  var serverInbox = { items: [] };
  var dirty = false;

  function fmt(n) { return (Number(n) || 0).toFixed(2); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function setMsg(t, kind) {
    var el = $('#syncState');
    if (!el) return;
    el.textContent = t;
    el.className = 'sync' + (kind ? ' ' + kind : '');
  }
  function hhmm() {
    var d = new Date(), p = function (x) { return String(x).padStart(2, '0'); };
    return p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function today() {
    var d = new Date();
    var p = function (x) { return String(x).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function uid(prefix) {
    return prefix + Date.now().toString(36).slice(-5) + Math.floor(Math.random() * 900 + 100);
  }

  /* ---------- 计算 ---------- */
  function totals(d) {
    var students = d.students || [], expenses = d.expenses || [];
    var due = 0, income = 0, paid = 0;
    students.forEach(function (s) {
      var du = Number(s.due) || 0, pa = Number(s.paid) || 0;
      due += du; income += pa;
      if (du > 0 && pa >= du) paid++;
    });
    var spent = expenses.reduce(function (a, e) { return a + (Number(e.amount) || 0); }, 0);
    return { due: due, income: income, spent: spent, balance: income - spent, paid: paid, n: students.length };
  }

  function refreshSummary() {
    var t = totals(data);
    $('#sumIn').value = '¥' + fmt(t.income);
    $('#sumOut').value = '¥' + fmt(t.spent);
    $('#sumBal').value = '¥' + fmt(t.balance);
    $('#sumPaid').value = t.paid + ' / ' + t.n;
    $('#rosterSub').textContent = '应缴合计 ¥' + fmt(t.due) + ' · 已缴 ' + t.paid + ' 人';
    $('#expSub').textContent = '共 ' + (data.expenses || []).length + ' 笔 · 合计 ¥' + fmt(t.spent);
    $('#clsName').textContent = (data.meta && data.meta.class) || '26IB-4';
    $('#stamp').textContent = (data.meta && data.meta.updated)
      ? new Date(data.meta.updated).toLocaleString('zh-CN', { hour12: false })
      : '—';
  }

  /* ---------- 渲染 ---------- */
  function renderStudents() {
    var body = $('#stuBody');
    body.innerHTML = (data.students || []).map(function (s) {
      var ok = (Number(s.paid) || 0) >= (Number(s.due) || 0) && (Number(s.due) || 0) > 0;
      return '<tr data-id="' + s.id + '" class="' + (ok ? 'done' : '') + '">' +
        '<td><input data-f="name" value="' + esc(s.name) + '" autocomplete="off"></td>' +
        '<td><input data-f="due" type="number" inputmode="decimal" min="0" step="10" value="' + (s.due == null ? '' : s.due) + '"></td>' +
        '<td><input data-f="paid" type="number" inputmode="decimal" min="0" step="10" value="' + (s.paid == null ? '' : s.paid) + '"></td>' +
        '<td><input data-f="date" type="date" value="' + esc(s.date || '') + '"></td>' +
        '<td><button class="x" type="button" data-del="' + s.id + '" aria-label="删除 ' + esc(s.name) + '">×</button></td>' +
        '</tr>';
    }).join('');
  }

  function renderExpenses() {
    var body = $('#expBody');
    var list = data.expenses || [];
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="6" style="padding:22px 6px;color:#79766d;font-size:12.5px">还没有支出记录</td></tr>';
      return;
    }
    body.innerHTML = list.map(function (e) {
      return '<tr data-id="' + e.id + '">' +
        '<td><input data-f="date" type="date" value="' + esc(e.date || '') + '"></td>' +
        '<td><input data-f="title" value="' + esc(e.title || '') + '" placeholder="买了什么" autocomplete="off">' +
        '<input data-f="note" value="' + esc(e.note || '') + '" placeholder="备注 / 凭证" style="margin-top:4px;font-size:11.5px;padding:4px 8px" autocomplete="off"></td>' +
        '<td><input class="num" data-f="amount" type="number" inputmode="decimal" min="0" step="0.01" value="' + (e.amount == null ? '' : e.amount) + '"></td>' +
        '<td><input data-f="category" list="cats" value="' + esc(e.category || '') + '" placeholder="类别" autocomplete="off"></td>' +
        '<td><input data-f="payer" value="' + esc(e.payer || '') + '" placeholder="经办人" autocomplete="off"></td>' +
        '<td><button class="x" type="button" data-del="' + e.id + '" aria-label="删除这笔">×</button></td>' +
        '</tr>';
    }).join('');
  }

  function renderPending() {
    var list = (inbox.items || []);
    $('#pendSub').textContent = list.length + ' 笔待确认';
    var host = $('#pendList');
    if (!list.length) {
      host.innerHTML = '<div class="empty3">出纳还没提交新单子。</div>';
      return;
    }
    host.innerHTML = list.map(function (it) {
      var isPay = it.type === 'payment';
      var main = isPay ? ((it.studentName || '同学') + ' 缴班费') : (it.title || '支出');
      var meta = [it.date, isPay ? ('¥' + fmt(it.paidAmount)) : ((it.category || '') + ' · ¥' + fmt(it.amount)),
        it.by || '出纳', it.note || ''].filter(Boolean).join(' · ');
      var thumb = it.receipt
        ? '<a href="' + esc(it.receipt) + '" target="_blank" rel="noopener"><img class="thumb" src="' + esc(it.receipt) + '" alt="凭证"></a>'
        : '<span class="noimg">无图</span>';
      return '<div class="pitem" data-id="' + it.id + '">' + thumb +
        '<div class="pi-main"><b>' + esc(main) + '</b><small>' + esc(meta) + '</small></div>' +
        '<div class="pi-act"><button class="ok" type="button" data-ok="' + it.id + '">确认入账</button>' +
        '<button type="button" data-no="' + it.id + '">退回</button></div></div>';
    }).join('');
  }

  function renderSettings() {
    var m = data.meta || {};
    $('#setClass').value = m.class || '';
    $('#setTerm').value = m.term || '';
    $('#setTreasurer').value = m.treasurer || '';
    var cw = $('#setCashier'); if (cw) cw.value = m.cashier || '';
    $('#setPer').value = m.perCapita == null ? '' : m.perCapita;
    $('#setPrivacy').value = m.privacy === 'masked' ? 'masked' : 'full';
  }

  function renderAll() {
    renderPending();
    renderStudents();
    renderExpenses();
    renderSettings();
    refreshSummary();
  }

  /* ---------- 脏标记与草稿 ---------- */
  function markDirty() {
    dirty = true;
    setMsg('修改还没同步…');
    saveDraft();
    scheduleSave();
  }
  var saveTimer = null;
  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), data: data, inbox: inbox }));
      } catch (e) { /* 存不下就算了 */ }
    }, 400);
  }
  function clearDraft() {
    localStorage.removeItem(DRAFT_KEY);
  }

  /* ---------- 事件 ---------- */
  function bindTable(bodyId, listKey) {
    var body = $('#' + bodyId);
    body.addEventListener('input', function (ev) {
      var input = ev.target.closest('input[data-f]');
      if (!input) return;
      var tr = input.closest('tr');
      var id = tr.dataset.id;
      var item = (data[listKey] || []).filter(function (x) { return x.id === id; })[0];
      if (!item) return;
      var f = input.dataset.f;
      item[f] = (f === 'due' || f === 'paid' || f === 'amount')
        ? (input.value === '' ? '' : Number(input.value))
        : input.value;
      if (listKey === 'students') {
        var ok = (Number(item.paid) || 0) >= (Number(item.due) || 0) && (Number(item.due) || 0) > 0;
        tr.classList.toggle('done', ok);
      }
      refreshSummary();
      markDirty();
    });
    body.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-del]');
      if (!btn) return;
      var id = btn.dataset.del;
      var item = (data[listKey] || []).filter(function (x) { return x.id === id; })[0];
      if (!item) return;
      var name = item.name || item.title || '这一条';
      if (!confirm('删掉「' + name + '」？')) return;
      data[listKey] = data[listKey].filter(function (x) { return x.id !== id; });
      (listKey === 'students' ? renderStudents : renderExpenses)();
      refreshSummary();
      markDirty();
    });
  }

  function bindSettings() {
    var map = [
      ['#setClass', 'class'], ['#setTerm', 'term'], ['#setTreasurer', 'treasurer'],
      ['#setPer', 'perCapita'], ['#setPrivacy', 'privacy']
    ];
    map.forEach(function (pair) {
      var el = $(pair[0]);
      el.addEventListener('input', function () {
        data.meta[pair[1]] = (pair[1] === 'perCapita')
          ? (el.value === '' ? '' : Number(el.value))
          : el.value;
        refreshSummary();
        markDirty();
      });
    });
    $('#setCashier').addEventListener('input', function () {
      data.meta.cashier = $('#setCashier').value.trim();
      markDirty();
    });
    $('#setCashierPw').addEventListener('change', function () {
      var v = $('#setCashierPw').value.trim();
      if (!v) return;
      if (v.length < 4) { alert('密码至少 4 位'); return; }
      sha256(v).then(function (h) {
        data.meta.cashierPasswordHash = h;
        $('#setCashierPw').value = '';
        setMsg('出纳密码已改，发布后生效', 'ok');
        markDirty();
      });
    });
    $('#setPw').addEventListener('change', function () {
      var v = $('#setPw').value.trim();
      if (!v) return;
      if (v.length < 4) { alert('密码至少 4 位'); return; }
      sha256(v).then(function (h) {
        data.meta.adminPasswordHash = h;
        $('#setPw').value = '';
        setMsg('密码已改，发布后生效', 'ok');
        markDirty();
      });
    });
  }

  /* ---------- 加/删 ---------- */
  function addStudent() {
    var n = (data.students || []).length + 1;
    data.students.push({
      id: uid('s'), name: '新同学', gender: '', due: Number(data.meta.perCapita) || 100,
      paid: 0, date: '', method: '微信', note: ''
    });
    renderStudents();
    refreshSummary();
    markDirty();
    var last = $('#stuBody').lastElementChild;
    if (last) last.querySelector('input[data-f="name"]').select();
  }

  function addExpense() {
    data.expenses = data.expenses || [];
    data.expenses.unshift({
      id: uid('e'), date: today(), title: '', amount: '', category: '班级活动',
      payer: data.meta.treasurer || '', note: ''
    });
    renderExpenses();
    refreshSummary();
    markDirty();
    var first = $('#expBody').firstElementChild;
    if (first) first.querySelector('input[data-f="title"]').focus();
  }

  function markAllPaid() {
    if (!confirm('把全班都标成已缴（实缴 = 应缴）？')) return;
    var d = today();
    (data.students || []).forEach(function (s) {
      s.paid = Number(s.due) || 0;
      s.date = s.date || d;
    });
    data.students.forEach(function (s) { s.date = s.date || d; });
    renderAll();
    markDirty();
  }

  /* ---------- 加密 / 编码 ---------- */
  function sha256(str) {
    if (!(window.crypto && crypto.subtle)) return Promise.reject(new Error('这个浏览器不支持加密校验'));
    var buf = new TextEncoder().encode(str);
    return crypto.subtle.digest('SHA-256', buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
    });
  }
  function b64utf8(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i += 4096) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 4096));
    }
    return btoa(bin);
  }

  /* ---------- 发布 ---------- */
  function pushJSON(path, obj, token, message) {
    var api = 'https://api.github.com/repos/' + data.meta.repo + '/contents/' + path;
    var headers = {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };
    function attempt(retry) {
      return fetch(api + '?ref=main&t=' + Date.now(), { headers: headers, cache: 'no-store' })
        .then(function (r) {
          if (r.status === 404) return null;
          if (!r.ok) return r.text().then(function (t) { throw new Error(path + ' 读取 ' + r.status + ' ' + t.slice(0, 120)); });
          return r.json();
        })
        .then(function (info) {
          var body = { message: message, content: b64utf8(JSON.stringify(obj, null, 2)), branch: 'main' };
          if (info && info.sha) body.sha = info.sha;
          return fetch(api, { method: 'PUT', headers: headers, body: JSON.stringify(body) })
            .then(function (r) {
              if ((r.status === 409 || r.status === 422) && retry) return attempt(false);
              if (!r.ok) return r.text().then(function (t) { throw new Error(path + ' 写入 ' + r.status + ' ' + t.slice(0, 120)); });
              return r.json();
            });
        });
    }
    return attempt(true);
  }

  var saveTimer = null, saving = false, again = false;

  function scheduleSave(delay) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, delay == null ? 1500 : delay);
  }

  function currentToken() {
    var el = $('#token');
    return ((el && el.value ? el.value : '') || localStorage.getItem(TOK_KEY) || '').trim();
  }

  function openConnect() {
    $('#connect').classList.remove('hide');
    setTimeout(function () { $('#token').focus(); }, 50);
  }

  function save(force) {
    if (saving) { again = true; return; }
    var tok = currentToken();
    if (!tok) {
      setMsg('还没连 GitHub，这次没同步上去', 'err');
      if (force) openConnect();
      return;
    }
    localStorage.setItem(TOK_KEY, tok);
    if (!data.meta.repo || !server) return;

    saving = true;
    setMsg('同步中…');
    var stamp = new Date().toISOString().replace(/\.\d+Z$/, '+00:00');
    data.meta.updated = stamp;
    var cleanInbox = { updated: stamp, items: (inbox.items || []).filter(function (it) { return !it.confirmed; }) };

    pushJSON('data.json', data, tok, '记账：更新班费账本')
      .then(function () { return pushJSON('inbox.json', cleanInbox, tok, '记账：更新待确认'); })
      .then(function () {
        server = JSON.parse(JSON.stringify(data));
        serverInbox = JSON.parse(JSON.stringify(cleanInbox));
        inbox = JSON.parse(JSON.stringify(cleanInbox));
        dirty = false;
        clearDraft();
        var st = $('#stamp');
        if (st) st.textContent = new Date(data.meta.updated).toLocaleString('zh-CN', { hour12: false });
        setMsg('已同步 · ' + hhmm(), 'ok');
      })
      .catch(function (err) {
        setMsg('没同步上：' + err.message, 'err');
      })
      .then(function () {
        saving = false;
        if (again) { again = false; scheduleSave(300); }
      });
  }

  function confirmItem(id) {
    var it = (inbox.items || []).filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    if (it.type === 'payment') {
      var st = (data.students || []).filter(function (s) {
        return s.id === it.studentId || s.name === it.studentName;
      })[0];
      if (!st) { setMsg('名单里找不到 ' + (it.studentName || ''), 'err'); return; }
      if (Number(st.paid) >= Number(st.due)) {
        inbox.items = (inbox.items || []).filter(function (x) { return x.id !== id; });
        dirty = true;
        renderAll();
        saveDraft();
        setMsg((it.studentName || '') + ' 已经缴过，这笔跳过了', 'ok');
        save(true);
        return;
      }
      st.paid = Number(it.paidAmount) || Number(st.due) || 0;
      st.date = it.date || today();
      st.method = '出纳收款';
    } else {
      if (!(data.expenses || []).some(function (e) { return e.src === it.id; })) {
        data.expenses = data.expenses || [];
        data.expenses.unshift({
          id: uid('e'), src: it.id, date: it.date || today(), title: it.title || '支出',
          amount: Number(it.amount) || 0, category: it.category || '其他',
          payer: it.by || '', note: it.note || '', receipt: it.receipt || ''
        });
      }
    }
    inbox.items = (inbox.items || []).filter(function (x) { return x.id !== id; });
    dirty = true;
    renderAll();
    saveDraft();
    setMsg('已入账，同步中…');
    save(true);
  }

  function rejectItem(id) {
    inbox.items = (inbox.items || []).filter(function (x) { return x.id !== id; });
    dirty = true;
    renderAll();
    saveDraft();
    setMsg('已退回，同步中…');
    save(true);
  }

  /* ---------- 导入导出 ---------- */
  function download() {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'data.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  function importFile(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var j = JSON.parse(String(fr.result));
        if (!j.students || !j.meta) throw new Error('不是这个账本的 data.json');
        data = j;
        renderAll();
        markDirty();
        setMsg('已导入，记得发布', 'ok');
      } catch (e) {
        setMsg('导入失败：' + e.message, 'err');
      }
    };
    fr.readAsText(file);
  }

  /* ---------- 启动 ---------- */
  function unlockUI() {
    $('#lock').classList.add('hide');
    $('#app').classList.remove('hide');
    $('#bar').classList.remove('hide');
  }

  function boot() {
    var draftRaw = localStorage.getItem(DRAFT_KEY);
    var draft = null;
    try { draft = draftRaw ? JSON.parse(draftRaw) : null; } catch (e) { draft = null; }

    Promise.all([
      fetch('data.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
      }),
      fetch('inbox.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : { items: [] }; })
        .catch(function () { return { items: [] }; })
    ])
      .then(function (res) {
        var d = res[0], ib = res[1] || { items: [] };
        server = d;
        inbox = JSON.parse(JSON.stringify(ib));
        serverInbox = JSON.parse(JSON.stringify(ib));
        if (draft && draft.data && JSON.stringify(draft.data) !== JSON.stringify(d)) {
          data = draft.data;
          if (draft.inbox) inbox = draft.inbox;
          dirty = true;
          renderAll();
          setMsg('上次的修改还没同步', 'err');
          scheduleSave(800);
        } else {
          data = JSON.parse(JSON.stringify(d));
          renderAll();
          setMsg(localStorage.getItem(TOK_KEY) ? '已同步' : '点右下角「设置」连接一次', localStorage.getItem(TOK_KEY) ? 'ok' : '');
        }
        $('#token').value = localStorage.getItem(TOK_KEY) || '';
        bindAll();
        if (sessionStorage.getItem(UNLOCK_KEY) === '1') unlockUI();
      })
      .catch(function (err) {
        $('#lock').innerHTML = '<p style="color:#b3302a">data.json 读不出来：' + esc(err.message) + '</p>';
      });
  }

  function bindAll() {
    $('#pendList').addEventListener('click', function (ev) {
      var ok = ev.target.closest('[data-ok]');
      if (ok) return confirmItem(ok.dataset.ok);
      var no = ev.target.closest('[data-no]');
      if (no && confirm('退回这笔？出纳要重新提交。')) rejectItem(no.dataset.no);
    });
    bindTable('stuBody', 'students');
    bindTable('expBody', 'expenses');
    bindSettings();
    $('#addStu').addEventListener('click', addStudent);
    $('#addExp').addEventListener('click', addExpense);
    $('#markAll').addEventListener('click', markAllPaid);

    $('#openConnect').addEventListener('click', openConnect);
    $('#closeConnect').addEventListener('click', function () { $('#connect').classList.add('hide'); });
    $('#connect').addEventListener('click', function (ev) {
      if (ev.target === $('#connect')) $('#connect').classList.add('hide');
    });
    $('#saveTok').addEventListener('click', function () {
      var v = currentToken();
      if (!v) { $('#token').focus(); return; }
      localStorage.setItem(TOK_KEY, v);
      $('#connect').classList.add('hide');
      setMsg('已连接，正在同步…', 'ok');
      $('#sheetErr').textContent = '';
      save(true);
    });

    $('#download').addEventListener('click', download);
    $('#upload').addEventListener('change', function (ev) {
      if (ev.target.files[0]) importFile(ev.target.files[0]);
      ev.target.value = '';
    });
    $('#reset').addEventListener('click', function () {
      if (!confirm('放弃本机改动，回到线上版本？')) return;
      data = JSON.parse(JSON.stringify(server));
      inbox = JSON.parse(JSON.stringify(serverInbox));
      dirty = false;
      clearDraft();
      renderAll();
      setMsg('已回到线上版本');
    });

    window.addEventListener('beforeunload', function (e) {
      if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  /* 密码门 */
  $('#lockForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var pw = $('#pw').value;
    if (!pw) return;
    var hash = (server && server.meta && server.meta.adminPasswordHash) || '';
    sha256(pw).then(function (h) {
      if (h === hash || !hash) {
        sessionStorage.setItem(UNLOCK_KEY, '1');
        unlockUI();
        $('#pw').value = '';
      } else {
        $('#pw').value = '';
        $('#pw').placeholder = '密码不对，再试一次';
        $('#pw').focus();
      }
    }).catch(function (err) {
      $('#pw').placeholder = err.message;
    });
  });

  boot();
})();
