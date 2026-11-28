/* 26IB-4 班费 — 老师监督页（只读） */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var UNLOCK_KEY = 'hj26ib4:teacher:unlocked';
  var ledger = null, inbox = { items: [] };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function num(n) { return (Number(n) || 0).toFixed(2); }
  function d2(s) { return s ? String(s).slice(5) : '—'; }
  function stamp(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    var p = function (x) { return String(x).padStart(2, '0'); };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function totals() {
    var due = 0, income = 0, paid = 0;
    (ledger.students || []).forEach(function (s) {
      due += Number(s.due) || 0; income += Number(s.paid) || 0;
      if ((Number(s.due) || 0) > 0 && (Number(s.paid) || 0) >= (Number(s.due) || 0)) paid++;
    });
    var spent = 0;
    (ledger.expenses || []).forEach(function (e) { spent += Number(e.amount) || 0; });
    return { due: due, income: income, spent: spent, bal: income - spent, paid: paid, n: (ledger.students || []).length };
  }

  function render() {
    var t = totals(), m = ledger.meta || {};
    $('#kDue').textContent = '¥' + num(t.due);
    $('#kIn').textContent = '¥' + num(t.income);
    $('#kOut').textContent = '¥' + num(t.spent);
    $('#kBal').textContent = '¥' + num(t.bal);
    $('#stamp').textContent = stamp(m.updated) + ' 更新';

    var rate = t.n ? Math.round(t.paid / t.n * 100) : 0;
    $('#rateNote').textContent = t.paid + ' / ' + t.n + ' 人已缴（' + rate + '%），应收 ¥' + num(t.due) +
      '，实收 ¥' + num(t.income) + (t.due > t.income ? '，差额 ¥' + num(t.due - t.income) : '，已收齐') + '。';

    function slot(label, v, role) {
      return (v && v !== role) ? (label + '：' + v) : role;
    }
    $('#stampBox').innerHTML = '<b>' + esc(m.school || '') + ' ' + esc(m.class || '') + ' · ' + esc(m.term || '') + '</b><br>' +
      esc(slot('记账人', m.treasurer, '记账人')) + '　' + esc(slot('出纳', m.cashier, '出纳')) + '　' + esc(slot('辅导员', m.teacher, '辅导员')) + '<br>' +
      '账目更新于 ' + esc(stamp(m.updated));

    // 流水
    var rows = [];
    if (t.income > 0) {
      var dates = (ledger.students || []).map(function (s) { return s.date; }).filter(Boolean).sort();
      rows.push({ date: dates[dates.length - 1] || '', title: '班费收取 · ' + t.paid + ' 人', sub: '每人 ¥' + (m.perCapita || ''), amount: t.income, dir: 'in' });
    }
    (ledger.expenses || []).forEach(function (e) {
      rows.push({
        date: e.date, title: e.title || '支出',
        sub: [e.category, e.payer ? '经办 ' + e.payer : '', e.note || ''].filter(Boolean).join(' · '),
        amount: Number(e.amount) || 0, dir: 'out', receipt: e.receipt || ''
      });
    });
    rows.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    $('#flowSub').textContent = rows.length + ' 笔';
    $('#flowBody').innerHTML = rows.map(function (r) {
      return '<tr><td>' + esc(d2(r.date)) + '</td>' +
        '<td>' + esc(r.title) + (r.sub ? '<br><span style="color:#79766d;font-size:11px">' + esc(r.sub) + '</span>' : '') +
        (r.receipt ? '<br><a class="rc" href="' + esc(r.receipt) + '" target="_blank" rel="noopener">凭证</a>' : '') + '</td>' +
        '<td class="r ' + (r.dir === 'in' ? 'in' : 'out') + '">' + (r.dir === 'in' ? '+' : '−') + num(r.amount) + '</td></tr>';
    }).join('') || '<tr><td colspan="3" style="color:#79766d;padding:14px 4px">还没有流水</td></tr>';

    // 待确认
    var pend = inbox.items || [];
    $('#pendSub').textContent = pend.length + ' 笔';
    $('#pendList').innerHTML = pend.length ? pend.map(function (it) {
      var isPay = it.type === 'payment';
      return '<div class="pitem"><div class="m"><b>' +
        esc(isPay ? ((it.studentName || '') + ' 缴班费') : (it.title || '支出')) + '</b>' +
        '<small>' + esc([it.date, isPay ? '¥' + num(it.paidAmount) : (it.category || '') + ' · ¥' + num(it.amount), it.by || '出纳'].filter(Boolean).join(' · ')) +
        (it.receipt ? '<br><a class="rc" href="' + esc(it.receipt) + '" target="_blank" rel="noopener">看凭证</a>' : '') + '</small></div>' +
        '<span style="color:#a98a00;white-space:nowrap">待确认</span></div>';
    }).join('') : '<p class="note">没有待确认的单据。</p>';

    // 名单
    $('#paySub').textContent = t.paid + ' / ' + t.n;
    $('#stuList').innerHTML = (ledger.students || []).map(function (s) {
      var ok = (Number(s.due) || 0) > 0 && (Number(s.paid) || 0) >= (Number(s.due) || 0);
      return '<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #ece8dc;font-size:13px">' +
        '<span>' + esc(s.name) + '</span>' +
        '<span style="color:' + (ok ? '#0d7a45' : '#b3302a') + ';font-size:11.5px">' + (ok ? '已缴' : '未缴') + '</span></div>';
    }).join('');
  }

  function unlockUI() {
    $('#lock').classList.add('hide');
    $('#app').classList.remove('hide');
  }

  function sha256(str) {
    var buf = new TextEncoder().encode(str);
    return crypto.subtle.digest('SHA-256', buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
    });
  }

  Promise.all([
    fetch('data.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
    }),
    fetch('inbox.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .catch(function () { return { items: [] }; })
  ]).then(function (res) {
    ledger = res[0];
    inbox = res[1] || { items: [] };
    render();
    if (sessionStorage.getItem(UNLOCK_KEY) === '1') unlockUI();
  }).catch(function (err) {
    $('#lock').innerHTML = '<p style="color:#b3302a">数据读不出来：' + esc(err.message) + '</p>';
  });

  $('#lockForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var pw = $('#pw').value;
    if (!pw || !ledger) return;
    var hash = (ledger.meta && ledger.meta.teacherPasswordHash) || '';
    sha256(pw).then(function (h) {
      if (h === hash || !hash) {
        sessionStorage.setItem(UNLOCK_KEY, '1');
        unlockUI();
      } else {
        $('#pw').value = '';
        $('#pw').placeholder = '密码不对，再试一次';
      }
    }).catch(function (err) { $('#pw').placeholder = err.message; });
  });
})();
