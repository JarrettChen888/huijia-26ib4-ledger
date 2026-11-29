/* 26IB-4 班费 — 出纳台 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var TOK_KEY = 'hj26ib4:cashier:token';
  var UNLOCK_KEY = 'hj26ib4:cashier:unlocked';
  var LOCAL_KEY = 'hj26ib4:cashier:draft';

  var ledger = null;      // data.json
  var remote = { items: [] };
  var localNew = [];      // 还没提交的
  var token = '';
  var shotData = '';      // 当前这笔的付款截图（压缩后的 dataURL）

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function num(n) { return (Number(n) || 0).toFixed(2); }
  function today() {
    var d = new Date(), p = function (x) { return String(x).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function uid() { return 'p' + Date.now().toString(36).slice(-6) + Math.floor(Math.random() * 90 + 10); }
  function setMsg(t, k) { var el = $('#msg'); el.textContent = t; el.className = 'msg' + (k ? ' ' + k : ''); }

  function sha256(str) {
    var buf = new TextEncoder().encode(str);
    return crypto.subtle.digest('SHA-256', buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
    });
  }
  function b64utf8(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 4096) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 4096));
    }
    return btoa(bin);
  }

  function compressImage(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1200, w = img.width, h = img.height;
        if (Math.max(w, h) > max) {
          var k = max / Math.max(w, h);
          w = Math.round(w * k); h = Math.round(h * k);
        }
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        cb(cv.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { cb(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(file);
  }

  function saveLocal() {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(localNew)); } catch (e) {}
  }

  /* ---------- 渲染 ---------- */
  function paidMap() {
    var m = {};
    (ledger.students || []).forEach(function (s) {
      var due = Number(s.due) || 0, paid = Number(s.paid) || 0;
      m[s.id] = { ok: due > 0 && paid >= due, name: s.name, due: due, paid: paid };
    });
    return m;
  }
  function pendingFor(studentId) {
    return (remote.items || []).filter(function (it) {
      return it.type === 'payment' && it.studentId === studentId;
    }).length + localNew.filter(function (it) {
      return it.type === 'payment' && it.studentId === studentId;
    }).length;
  }

  function renderSummary() {
    var income = 0, spent = 0, due = 0;
    (ledger.students || []).forEach(function (s) {
      income += Number(s.paid) || 0; due += Number(s.due) || 0;
    });
    (ledger.expenses || []).forEach(function (e) { spent += Number(e.amount) || 0; });
    $('#sIn').textContent = '¥' + num(income);
    $('#sOut').textContent = '¥' + num(spent);
    $('#sBal').textContent = '¥' + num(income - spent);
    $('#whoIs').textContent = '出纳 ' + (ledger.meta.cashier || '') + ' · ' + (ledger.meta.class || '');
    var n = (remote.items || []).length;
    $('#inboxNote').textContent = n
      ? '已提交 ' + n + ' 笔，等记账人确认后进正式账本'
      : '还没有待确认的单子';
  }

  function renderStudents() {
    var pm = paidMap();
    var pend = {};
    (remote.items || []).forEach(function (it) {
      if (it.type === 'payment') pend[it.studentId] = (pend[it.studentId] || 0) + 1;
    });
    localNew.forEach(function (it) {
      if (it.type === 'payment') pend[it.studentId] = (pend[it.studentId] || 0) + 1;
    });
    var paid = 0;
    (ledger.students || []).forEach(function (s) { if (pm[s.id] && pm[s.id].ok) paid++; });
    $('#paySub').textContent = '已缴 ' + paid + ' / ' + (ledger.students || []).length;

    $('#stuList').innerHTML = (ledger.students || []).map(function (s) {
      var info = pm[s.id] || { ok: false, due: 0 };
      var p = pend[s.id] ? '<span class="s pend">待确认</span>'
        : info.ok ? '<span class="s">已缴</span>'
          : '<button type="button" data-pay="' + s.id + '">已收 ¥' + (Number(s.due) || 0) + '</button>';
      return '<div class="stu"><span class="n">' + esc(s.name) + '</span>' + p + '</div>';
    }).join('');
  }

  function renderPending() {
    var host = $('#pendList');
    $('#pendSub').textContent = localNew.length + ' 笔待提交';
    if (!localNew.length) {
      host.innerHTML = '<div class="empty2">还没有要提交的记录</div>';
      return;
    }
    host.innerHTML = localNew.map(function (it) {
      var isPay = it.type === 'payment';
      var thumb = '';
      if (!isPay) {
        thumb = (it.receiptData || it.receipt)
          ? '<img class="thumb" src="' + (it.receiptData || it.receipt) + '" alt="">'
          : '<span class="noimg">无图</span>';
      }
      return '<div class="item" data-id="' + it.id + '">' + thumb +
        '<span class="i-n">' + esc(isPay ? (it.studentName + ' 班费') : it.title) +
        '<small>' + esc(isPay ? ('收款 · ' + it.date) : ((it.category || '') + ' · ' + it.date)) + '</small></span>' +
        '<input class="amt" type="number" inputmode="decimal" min="0" step="0.01" data-amt="' + it.id + '" value="' + (isPay ? it.paidAmount : it.amount) + '">' +
        '<button class="x" type="button" data-del="' + it.id + '" aria-label="撤销">×</button>' +
        '</div>';
    }).join('');
  }

  function renderAll() { renderSummary(); renderStudents(); renderPending(); }

  /* ---------- 事件 ---------- */
  function bind() {
    $('#eDate').value = today();

    $('#eShot').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) { shotData = ''; $('#shotPrev').innerHTML = ''; return; }
      $('#shotPrev').textContent = '处理中…';
      compressImage(f, function (url) {
        shotData = url || '';
        $('#shotPrev').innerHTML = url
          ? '<img src="' + url + '" alt="付款截图预览">'
          : '这张图读不出来，换一张试试';
        if (!url) $('#eShot').value = '';
      });
    });

    $('#addExp').addEventListener('click', function () {
      var amt = parseFloat($('#eAmt').value);
      var title = $('#eTitle').value.trim();
      if (!title) { setMsg('写清楚买了什么', 'err'); $('#eTitle').focus(); return; }
      if (!(amt > 0)) { setMsg('金额要大于 0', 'err'); $('#eAmt').focus(); return; }
      if (!shotData) { setMsg('先传一张付款截图', 'err'); $('#eShot').focus(); return; }
      localNew.unshift({
        id: uid(), type: 'expense', date: $('#eDate').value || today(),
        title: title, amount: amt, category: $('#eCat').value,
        by: (ledger.meta && ledger.meta.cashier && ledger.meta.cashier !== '出纳') ? ledger.meta.cashier : '出纳',
        note: $('#eNote').value.trim(), createdAt: new Date().toISOString(),
        receiptData: shotData
      });
      $('#eTitle').value = ''; $('#eAmt').value = ''; $('#eNote').value = '';
      $('#eShot').value = ''; shotData = ''; $('#shotPrev').innerHTML = '';
      saveLocal(); renderAll();
      setMsg('已加入，最后点「提交给记账人」', 'ok');
    });

    $('#stuList').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-pay]');
      if (!btn) return;
      var id = btn.dataset.pay;
      var s = (ledger.students || []).filter(function (x) { return x.id === id; })[0];
      if (!s) return;
      var info = paidMap()[id];
      if (info && info.ok) { setMsg(s.name + ' 已经缴过了', 'ok'); return; }
      localNew.unshift({
        id: uid(), type: 'payment', date: today(), studentId: s.id, studentName: s.name,
        paidAmount: Number(s.due) || 0, createdAt: new Date().toISOString()
      });
      saveLocal(); renderAll();
      setMsg('已加入，最后点「提交给记账人」', 'ok');
    });

    $('#pendList').addEventListener('input', function (ev) {
      var inp = ev.target.closest('[data-amt]');
      if (!inp) return;
      var id = inp.dataset.amt;
      localNew.forEach(function (it) {
        if (it.id !== id) return;
        if (it.type === 'payment') it.paidAmount = Number(inp.value) || 0;
        else it.amount = Number(inp.value) || 0;
      });
      saveLocal();
    });

    $('#pendList').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-del]');
      if (!btn) return;
      localNew = localNew.filter(function (it) { return it.id !== btn.dataset.del; });
      saveLocal(); renderAll();
    });

    $('#tabExp').addEventListener('click', function () { switchTab('exp'); });
    $('#tabPay').addEventListener('click', function () { switchTab('pay'); });

    $('#submit').addEventListener('click', submit);
    $('#closeConnect').addEventListener('click', function () { $('#connect').classList.add('hide'); });
    $('#connect').addEventListener('click', function (ev) {
      if (ev.target === $('#connect')) $('#connect').classList.add('hide');
    });
    $('#saveTok').addEventListener('click', function () {
      var v = ($('#token').value || '').trim();
      if (!v) { $('#token').focus(); return; }
      localStorage.setItem(TOK_KEY, v);
      $('#connect').classList.add('hide');
      setMsg('已连接，可以提交了', 'ok');
    });
  }

  function openConnect(hint) {
    $('#sheetErr').textContent = hint || '';
    $('#connect').classList.remove('hide');
    setTimeout(function () { $('#token').focus(); }, 50);
  }

  function switchTab(which) {
    var isExp = which === 'exp';
    $('#tabExp').setAttribute('aria-selected', String(isExp));
    $('#tabPay').setAttribute('aria-selected', String(!isExp));
    $('#paneExp').classList.toggle('hide', !isExp);
    $('#panePay').classList.toggle('hide', isExp);
  }

  /* ---------- 提交 ---------- */
  function uploadReceipt(id, dataUrl, tok) {
    var b64 = String(dataUrl).split(',')[1] || '';
    var api = 'https://api.github.com/repos/' + ledger.meta.repo + '/contents/receipts/' + id + '.jpg';
    return fetch(api, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + tok,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ message: '出纳凭证 ' + id, content: b64, branch: 'main' })
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('截图上传 ' + r.status + ' ' + t.slice(0, 100)); });
      return 'receipts/' + id + '.jpg';
    });
  }

  var submitting = false;

  function submit() {
    if (submitting) return;
    if (!localNew.length) { setMsg('还没有要提交的记录', 'err'); return; }
    var tok = (($('#token') && $('#token').value) || localStorage.getItem(TOK_KEY) || '').trim();
    if (!tok) { openConnect('第一次用：填一次 Token，只存这台手机'); setMsg('先填一次 Token', 'err'); return; }
    localStorage.setItem(TOK_KEY, tok);

    var repo = ledger.meta.repo;
    var api = 'https://api.github.com/repos/' + repo + '/contents/inbox.json';
    var headers = {
      Authorization: 'Bearer ' + tok,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };
    submitting = true;
    setMsg('正在上传截图…');

    function attempt(isRetry) {
      return fetch(api + '?ref=main&t=' + Date.now(), { headers: headers, cache: 'no-store' })
        .then(function (r) {
          if (r.status === 404) return null;
          if (!r.ok) return r.text().then(function (t) { throw new Error('读取 ' + r.status + ' ' + t.slice(0, 120)); });
          return r.json();
        })
        .then(function (info) {
          var remoteItems = [];
          if (info && info.content) {
            try {
              var bin = atob(info.content.replace(/\s/g, ''));
              var bytes = new Uint8Array(bin.length);
              for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              remoteItems = (JSON.parse(new TextDecoder().decode(bytes)).items) || [];
            } catch (e) { remoteItems = []; }
          }
          var seen = {};
          remoteItems.forEach(function (it) { seen[it.id] = 1; });
          var mine = localNew.filter(function (it) { return !seen[it.id]; }).map(function (it) {
            var copy = JSON.parse(JSON.stringify(it));
            delete copy.receiptData;
            return copy;
          });
          var merged = remoteItems.concat(mine);
          var body = {
            message: '出纳提交 · ' + new Date().toLocaleString('zh-CN', { hour12: false }),
            content: b64utf8(JSON.stringify({ updated: new Date().toISOString(), items: merged }, null, 2)),
            branch: 'main'
          };
          if (info && info.sha) body.sha = info.sha;
          return fetch(api, { method: 'PUT', headers: headers, body: JSON.stringify(body) })
            .then(function (r) {
              if ((r.status === 409 || r.status === 422) && isRetry) return attempt(false);
              if (!r.ok) return r.text().then(function (t) { throw new Error('提交 ' + r.status + ' ' + t.slice(0, 120)); });
              return merged;
            });
        });
    }

    var shots = localNew.filter(function (it) { return it.receiptData; });
    Promise.all(shots.map(function (it) {
      return uploadReceipt(it.id, it.receiptData, tok).then(function (path) {
        it.receipt = path;
        delete it.receiptData;
        saveLocal();
        renderPending();
      });
    })).then(function () {
      setMsg('正在提交…');
      return attempt(true);
    }).then(function (merged) {
      remote.items = merged;
      localNew = [];
      saveLocal();
      renderAll();
      setMsg('已提交 · 记账人确认后入账', 'ok');
    }).catch(function (err) {
      setMsg('提交失败：' + err.message, 'err');
      openConnect('上一次没提交成功：' + err.message);
    }).then(function () {
      submitting = false;
      renderPending();
    });
  }

  /* ---------- 启动 ---------- */
  function unlockUI() {
    $('#lock').classList.add('hide');
    $('#app').classList.remove('hide');
    $('#bar').classList.remove('hide');
  }

  function boot() {
    Promise.all([
      fetch('data.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
      }),
      fetch('inbox.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : { items: [] }; })
        .catch(function () { return { items: [] }; })
    ]).then(function (res) {
      ledger = res[0];
      remote = res[1] || { items: [] };
      try { localNew = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]') || []; } catch (e) { localNew = []; }
      $('#token').value = localStorage.getItem(TOK_KEY) || '';
      bind();
      renderAll();
      if (sessionStorage.getItem(UNLOCK_KEY) === '1') unlockUI();
    }).catch(function (err) {
      $('#lock').innerHTML = '<p style="color:#b3302a">数据读不出来：' + esc(err.message) + '</p>';
    });
  }

  $('#lockForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var pw = $('#pw').value;
    if (!pw || !ledger) return;
    var hash = (ledger.meta && ledger.meta.cashierPasswordHash) || '';
    sha256(pw).then(function (h) {
      if (h === hash || !hash) {
        sessionStorage.setItem(UNLOCK_KEY, '1');
        unlockUI();
        $('#pw').value = '';
      } else {
        $('#pw').value = '';
        $('#pw').placeholder = '密码不对，再试一次';
      }
    }).catch(function (err) { $('#pw').placeholder = err.message; });
  });

  boot();
})();
