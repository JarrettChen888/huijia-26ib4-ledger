/* 26IB-4 班费账本 — 前台逻辑 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };

  function fmt(n) {
    var v = Math.abs(Number(n) || 0);
    return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtInt(n) {
    return (Number(n) || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
  }
  function md(dateStr) {
    if (!dateStr) return { d: '—', y: '' };
    var p = String(dateStr).slice(0, 10).split('-');
    return { d: p[1] + '-' + p[2], y: p[0] };
  }
  function clock(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    var p = function (x) { return String(x).padStart(2, '0'); };
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  var state = { data: null, flow: 'all', roster: 'all', q: '' };

  function compute(d) {
    var students = (d.students || []).slice();
    var expenses = (d.expenses || []).slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
    var due = 0, income = 0, paid = 0;
    students.forEach(function (s) {
      var du = Number(s.due) || 0, pa = Number(s.paid) || 0;
      due += du; income += pa;
      if (du > 0 && pa >= du) paid++;
    });
    var spent = expenses.reduce(function (a, e) { return a + (Number(e.amount) || 0); }, 0);
    var unpaidList = students.filter(function (s) {
      return (Number(s.due) || 0) > 0 && (Number(s.paid) || 0) < (Number(s.due) || 0);
    });
    return {
      students: students, expenses: expenses, due: due, income: income,
      spent: spent, balance: income - spent, paidCount: paid,
      unpaid: unpaidList
    };
  }

  function mask(name) {
    var meta = state.data.meta || {};
    if (meta.privacy !== 'masked') return name;
    var s = String(name);
    if (s.length <= 1) return s;
    return s[0] + new Array(Math.max(1, s.length - 1)).join('*') + (s.length > 2 ? s.slice(-1) : '');
  }

  /* ---------- 渲染 ---------- */

  var counted = false;

  function paintBalance(v) {
    var sign = v < 0 ? '−' : '';
    var abs = Math.abs(v);
    var int = Math.floor(abs);
    var dec = Math.round((abs - int) * 100);
    if (dec === 100) { int += 1; dec = 0; }
    $('#balInt').textContent = sign + fmtInt(int);
    $('#balDec').textContent = '.' + String(dec).padStart(2, '0');
  }

  function animateBalance(target) {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || counted) { counted = true; paintBalance(target); return; }
    counted = true;
    var t0 = performance.now(), dur = 950;
    function step(now) {
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      paintBalance(target * e);
      if (p < 1) requestAnimationFrame(step);
      else paintBalance(target);
    }
    requestAnimationFrame(step);
  }

  function renderPeople(c) {
    var host = $('#people');
    if (!host) return;
    var list = c.students || [];
    host.style.setProperty('--n', String(list.length || 31));
    host.innerHTML = list.map(function (s, i) {
      var ok = (Number(s.due) || 0) > 0 && (Number(s.paid) || 0) >= (Number(s.due) || 0);
      return '<i class="' + (ok ? 'on' : '') + '" style="animation-delay:' + (i * 16) + 'ms" title="' +
        esc(s.name) + (ok ? ' · 已缴' : ' · 待缴') + '"></i>';
    }).join('');
  }

  function renderHero(c) {
    var m = state.data.meta || {};

    $('#clsName').textContent = m.class || '26IB-4';
    $('#clsSub').textContent = ['班费账本', m.term].filter(Boolean).join(' · ');
    $('#sumIn').textContent = '¥' + fmt(c.income);
    $('#sumOut').textContent = '¥' + fmt(c.spent);
    $('#sumDue').textContent = '¥' + fmt(c.due);
    $('#paidCount').textContent = c.paidCount;
    $('#totalCount').textContent = c.students.length;
    $('#updatedAt').textContent = clock(m.updated) + ' 更新';

    var pend = (state.inbox || []).length;
    var note = $('#pendingNote');
    if (note) {
      if (pend) {
        note.hidden = false;
        note.innerHTML = '出纳已提交 <b>' + pend + '</b> 笔，等记账人确认后入账';
      } else { note.hidden = true; }
    }
    if (m.treasurer) { var tr = $('#treasurerLink'); if (tr) tr.textContent = m.treasurer; }
    if (m.cashier) { var cw = $('#cashierLink'); if (cw) cw.textContent = m.cashier; }
    if (m.teacher) { var tl = $('#teacherLink'); if (tl) tl.textContent = m.teacher; }

    if (m.term && $('#termLabel')) {
      $('#termLabel').textContent = String(m.term).split('·')[0].trim();
      $('#termLabel').title = m.term;
    }
    $('#footMeta').textContent = (m.school || '') + ' · ' + (m.class || '') + ' · ' +
      (m.term || '') + ' · 共 ' + c.students.length + ' 人';
    $('#footTime').textContent = '更新于 ' + clock(m.updated);
    document.title = (m.class || '') + ' 班费账本 · ' + (m.school || '北京市私立汇佳学校');

    renderPeople(c);
    animateBalance(c.balance);
  }

  function flowRows(c) {
    var rows = [];
    (state.inbox || []).forEach(function (it) {
      var isPay = it.type === 'payment';
      rows.push({
        type: isPay ? 'in' : 'out', pending: true, date: it.date,
        title: isPay ? ((it.studentName || '同学') + ' 缴班费') : (it.title || '出纳提交'),
        sub: ['待记账确认', it.category || '', isPay ? ('已收 ¥' + fmtInt(it.paidAmount || 0)) : (it.by || '出纳')].filter(Boolean).join(' · '),
        amount: Number(isPay ? it.paidAmount : it.amount) || 0
      });
    });
    if (c.income > 0) {
      var dates = c.students.map(function (s) { return s.date; }).filter(Boolean).sort();
      var latest = dates[dates.length - 1] || (state.data.meta || {}).updated || '';
      var method = c.students.map(function (s) { return s.method; }).filter(Boolean)[0] || '';
      var dueV = c.students.length ? (Number(c.students[0].due) || 0) : 0;
      rows.push({
        type: 'in', date: latest, title: '班费收取 · ' + c.paidCount + ' 人',
        sub: ['每人 ¥' + fmtInt(dueV), method, c.unpaid.length ? c.unpaid.length + ' 人未缴' : '全员齐'].filter(Boolean).join(' · '),
        amount: c.income
      });
    }
    c.expenses.forEach(function (e) {
      rows.push({
        type: 'out', date: e.date, title: e.title || '未命名支出',
        sub: [e.category, e.payer ? '经办 ' + e.payer : '', e.note || ''].filter(Boolean).join(' · '),
        amount: Number(e.amount) || 0, receipt: e.receipt || ''
      });
    });
    return rows.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
  }

  function renderFlow(c) {
    var all = flowRows(c);
    var rows = all.filter(function (r) {
      return state.flow === 'all' ? true : (state.flow === 'in' ? r.type === 'in' : r.type === 'out');
    });
    var nIn = all.filter(function (r) { return r.type === 'in'; }).length;
    var nOut = all.filter(function (r) { return r.type === 'out'; }).length;

    $('#nAll').textContent = all.length;
    $('#nIn').textContent = nIn;
    $('#nOut').textContent = nOut;
    $('#flowMeta').textContent = '共 ' + all.length + ' 笔 · 余额 ¥' + fmt(c.balance);

    var host = $('#flow');
    if (!rows.length) {
      host.innerHTML = state.flow === 'out'
        ? '<div class="empty"><b>还没有支出</b>班费一分没动。买了东西，记账人会在 3 分钟内补上。</div>'
        : '<div class="empty"><b>还没有流水</b>等第一笔班费入账。</div>';
      return;
    }
    host.innerHTML = rows.map(function (r) {
      var d = md(r.date);
      var sign = r.type === 'in' ? '+' : '−';
      return '<div class="row' + (r.pending ? ' pend' : '') + '">' +
        '<div class="d"><b>' + d.d + '</b>' + d.y + '</div>' +
        '<div class="t">' + esc(r.title) + (r.pending ? '<span class="tag">待确认</span>' : '') +
        (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') +
        (r.receipt ? '<a class="rcpt" href="' + esc(r.receipt) + '" target="_blank" rel="noopener">' +
          '<img src="' + esc(r.receipt) + '" alt="付款凭证" loading="lazy"></a>' : '') + '</div>' +
        '<div class="a ' + (r.type === 'in' ? 'in' : 'out') + '">' + sign + fmt(r.amount) + '</div>' +
        '</div>';
    }).join('');
  }

  function renderBars(c) {
    var map = {};
    c.expenses.forEach(function (e) {
      var k = e.category || '未分类';
      map[k] = (map[k] || 0) + (Number(e.amount) || 0);
    });
    var list = Object.keys(map).map(function (k) { return { k: k, v: map[k] }; })
      .sort(function (a, b) { return b.v - a.v; });
    var host = $('#bars');
    if (!list.length) {
      $('#catMeta').textContent = '暂无支出';
      host.innerHTML = '<div class="empty"><b>支出还是 0</b>记账后这里会按用途自动分块。</div>';
      return;
    }
    var max = list[0].v || 1;
    $('#catMeta').textContent = list.length + ' 类 · 合计 ¥' + fmt(c.spent);
    host.innerHTML = list.map(function (x) {
      var pct = Math.max(3, Math.round(x.v / max * 100));
      return '<div class="bar">' +
        '<span class="lb">' + esc(x.k) + '</span>' +
        '<span class="tr"><i style="width:' + pct + '%"></i></span>' +
        '<span class="vl num">¥' + fmt(x.v) + '</span>' +
        '</div>';
    }).join('');
  }

  function renderRoster(c) {
    var q = state.q.trim();
    var list = c.students.filter(function (s) {
      if (state.roster === 'unpaid' && !((Number(s.due) || 0) > 0 && (Number(s.paid) || 0) < (Number(s.due) || 0))) return false;
      if (q && String(s.name).indexOf(q) === -1) return false;
      return true;
    });
    $('#rosterMeta').textContent = '已缴 ' + c.paidCount + ' / ' + c.students.length +
      (c.unpaid.length ? ' · 待缴 ' + c.unpaid.length : ' · 全部到齐');

    var host = $('#roster');
    if (!list.length) {
      host.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>没有匹配的同学</b>换个字试试，或清空搜索。</div>';
      return;
    }
    host.innerHTML = list.map(function (s) {
      var du = Number(s.due) || 0, pa = Number(s.paid) || 0;
      var ok = du > 0 && pa >= du;
      var right = ok
        ? '<span class="st ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>¥' + fmtInt(pa) + '</span>'
        : '<span class="st no">待缴 ¥' + fmtInt(Math.max(0, du - pa)) + '</span>';
      return '<div class="person' + (ok ? '' : ' off') + '">' +
        '<span class="nm">' + esc(mask(s.name)) + '</span>' +
        right + '</div>';
    }).join('');
  }

  function renderRules() {
    var rules = (state.data.meta || {}).rules || [];
    $('#rules').innerHTML = rules.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
    var sec = $('#rules').closest('.sec');
    if (!rules.length && sec) sec.style.display = 'none';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function renderAll() {
    var c = compute(state.data);
    renderHero(c);
    renderFlow(c);
    renderBars(c);
    renderRoster(c);
    renderRules();
  }

  /* ---------- 交互 ---------- */

  function bind() {
    document.querySelectorAll('.chip[data-f]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.flow = b.dataset.f;
        document.querySelectorAll('.chip[data-f]').forEach(function (x) {
          x.setAttribute('aria-pressed', String(x === b));
        });
        renderFlow(compute(state.data));
      });
    });
    document.querySelectorAll('.chip[data-r]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.roster = b.dataset.r;
        document.querySelectorAll('.chip[data-r]').forEach(function (x) {
          x.setAttribute('aria-pressed', String(x === b));
        });
        renderRoster(compute(state.data));
      });
    });
    var q = $('#q');
    if (q) q.addEventListener('input', function () {
      state.q = q.value;
      renderRoster(compute(state.data));
    });
  }

  /* ---------- 启动 ---------- */

  Promise.all([
    fetch('data.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
    }),
    fetch('inbox.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .catch(function () { return { items: [] }; })
  ])
    .then(function (res) {
      state.data = res[0];
      state.inbox = (res[1] && res[1].items) || [];
      bind();
      renderAll();
    })
    .catch(function (err) {
      $('#flow').innerHTML = '<div class="empty"><b>数据没加载出来</b>' +
        '刷新一下；如果还不行，检查 data.json 是否还在。' + esc(err.message) + '</div>';
    });
})();
