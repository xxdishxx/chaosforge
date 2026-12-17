
/* ===== اختبار الصدمات — ChaosForge: mounting + logic (self-contained) ===== */
(function () {
  'use strict';

  var ANCHOR_ID = 'scene';
  var SECTION_ID = 'cf-stress';
  var TEMPLATE_ID = 'cfs-template';
  var SAFE_MARGIN = 0.25;

  var PRESETS = {
    launch: { cost: 250000, revenue: 420000 },
    branch: { cost: 900000, revenue: 1150000 },
    ads: { cost: 120000, revenue: 175000 },
    price: { cost: 200000, revenue: 235000 }
  };

  // Each shock multiplies cost and/or revenue. All four at once = the worst case.
  var SHOCKS = {
    sales: { label: 'هبوط المبيعات 40%', cost: 1, revenue: 0.6 },
    cost: { label: 'ارتفاع التكلفة 30%', cost: 1.3, revenue: 1 },
    delay: { label: 'تأخير الإطلاق', cost: 1.15, revenue: 0.9 },
    rival: { label: 'دخول منافس بسعر أقل', cost: 1, revenue: 0.85 }
  };
  var SHOCK_ORDER = ['sales', 'cost', 'delay', 'rival'];

  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

  function fmt(n) {
    return nf.format(Math.round(Math.abs(n)));
  }
  function pct(n) {
    return Math.round(n * 100) + '%';
  }
  function marginText(result) {
    return result.revenue > 0 ? pct(result.margin) : 'لا إيراد';
  }
  function readNumber(input) {
    var v = parseFloat(input.value);
    return isFinite(v) && v > 0 ? Math.min(v, 1e12) : 0;
  }

  function applyShocks(cost, revenue, active) {
    var c = cost;
    var r = revenue;
    for (var i = 0; i < SHOCK_ORDER.length; i++) {
      var key = SHOCK_ORDER[i];
      if (active[key]) {
        c *= SHOCKS[key].cost;
        r *= SHOCKS[key].revenue;
      }
    }
    var profit = r - c;
    return {
      cost: c,
      revenue: r,
      profit: profit,
      margin: r > 0 ? profit / r : profit >= 0 ? 0 : -1
    };
  }

  function activeLabels(active) {
    var out = [];
    for (var i = 0; i < SHOCK_ORDER.length; i++) {
      if (active[SHOCK_ORDER[i]]) out.push(SHOCKS[SHOCK_ORDER[i]].label);
    }
    return out;
  }

  function verdictOf(result, cost, revenue, shocks) {
    if (cost <= 0 && revenue <= 0) {
      return {
        state: 'warn',
        title: 'أدخل الأرقام',
        note: 'لا حكم بدون تكلفة وعائد: اكتب الرقمين أو اختر سيناريو جاهزاً.'
      };
    }
    if (result.profit < 0) {
      return {
        state: 'bad',
        title: 'أوقف القرار',
        note: 'بعد الصدمات تصبح النتيجة خسارة صافية ' + fmt(result.profit) + '. التكلفة تتجاوز العائد.'
      };
    }
    if (result.margin < SAFE_MARGIN) {
      return {
        state: 'warn',
        title: 'نفّذ بحذر',
        note: 'الهامش المتوقع ' + marginText(result) + ' فقط: صدمة واحدة إضافية تقلبه إلى خسارة. ثبّت السعر أو خفّض التكلفة قبل الالتزام.'
      };
    }
    return {
      state: 'ok',
      title: 'نفّذ القرار',
      note: 'الهامش المتوقع ' + marginText(result) + ' يترك مساحة للصدمات' + (shocks.length ? ' المفعّلة' : '') + '. النتيجة تبقى موجبة.'
    };
  }

  function init(root) {
    if (!root || root.getAttribute('data-cfs-ready') === '1') return;
    root.setAttribute('data-cfs-ready', '1');

    var costEl = root.querySelector('#cfs-cost');
    var revenueEl = root.querySelector('#cfs-revenue');
    var verdictEl = root.querySelector('#cfs-verdict');
    var verdictText = root.querySelector('#cfs-verdict-text');
    var verdictNote = root.querySelector('#cfs-verdict-note');
    var profitEl = root.querySelector('#cfs-profit');
    var revOut = root.querySelector('#cfs-revenue-out');
    var costOut = root.querySelector('#cfs-cost-out');
    var worstEl = root.querySelector('#cfs-worst');
    var worstLabel = root.querySelector('#cfs-worst-label');
    var worstNote = root.querySelector('#cfs-worst-note');
    var copyBtn = root.querySelector('#cfs-copy');
    var statusEl = root.querySelector('#cfs-copy-status');
    var fallbackEl = root.querySelector('#cfs-report');

    var presetBtns = root.querySelectorAll('.cfs-preset');
    var shockBtns = root.querySelectorAll('.cfs-shock');
    var active = { sales: false, cost: false, delay: false, rival: false };
    var current = null;
    var statusTimer = 0;

    function markPreset(name) {
      for (var i = 0; i < presetBtns.length; i++) {
        presetBtns[i].setAttribute('aria-pressed', presetBtns[i].getAttribute('data-preset') === name ? 'true' : 'false');
      }
    }

    function render() {
      var cost = readNumber(costEl);
      var revenue = readNumber(revenueEl);
      var benchmark = window.chaosLab?.benchmark();
      var adjusted = revenue * (1 + (benchmark?.applied ? benchmark.move / 100 : 0));
      var baseline = document.getElementById('lab-baseline');
      if (baseline) baseline.textContent = 'صافي الربح قبل الصدمات وأثر السوق: ' + (revenue < cost ? '−' : '') + fmt(revenue - cost);
      var result = applyShocks(cost, adjusted, active);
      var worst = applyShocks(cost, adjusted, { sales: true, cost: true, delay: true, rival: true });
      var labels = activeLabels(active);
      var empty = cost <= 0 && revenue <= 0;
      var verdict = verdictOf(result, cost, revenue, labels);
      var spread = Math.max(1, Math.abs(revenue-cost), Math.abs(result.profit), Math.abs(worst.profit));
      [['base', revenue-cost], ['current', result.profit], ['worst', worst.profit]].forEach(function(item){
        var bar = document.getElementById('bar-'+item[0]);
        if (!bar) return;
        var value=item[1], width=Math.abs(value)/spread*50;
        bar.style.setProperty('--bar-width', width+'%');
        bar.style.setProperty('--bar-left', (50-(value<0?width:0))+'%');
        bar.dataset.sign = value<0?'negative':'positive';
        document.getElementById('bar-'+item[0]+'-label').textContent = empty?'—':(value>0?'+':value<0?'−':'')+fmt(value);
      });


      verdictEl.setAttribute('data-state', verdict.state);
      verdictText.textContent = verdict.title;
      verdictNote.textContent = verdict.note;

      profitEl.textContent = empty ? '—' : result.profit === 0 ? '0' : (result.profit > 0 ? '+' : '-') + fmt(result.profit);
      profitEl.className = result.profit >= 0 ? 'is-ok' : 'is-bad';
      revOut.textContent = fmt(result.revenue);
      costOut.textContent = fmt(result.cost);

      var worstLoss = -worst.profit;
      if (empty) {
        worstLabel.textContent = 'أسوأ سيناريو';
        worstEl.textContent = '—';
        worstEl.className = 'cfs-worst-value is-idle';
        worstNote.textContent = 'أدخل التكلفة والعائد ليُحسب أسوأ سيناريو.';
      } else if (worstLoss > 0) {
        worstLabel.textContent = 'أسوأ سيناريو — خسارة صافية';
        worstEl.textContent = fmt(worstLoss);
        worstEl.className = 'cfs-worst-value is-bad';
        worstNote.textContent = 'لو وقعت الصدمات الأربع معاً على نفس القرار.';
      } else {
        worstLabel.textContent = 'أسوأ سيناريو — لا خسارة';
        worstEl.textContent = '0';
        worstEl.className = 'cfs-worst-value is-ok';
        worstNote.textContent = 'حتى مع الصدمات الأربع معاً، يبقى العائد فوق التكلفة.';
      }

      current = {
        verdict: verdict,
        result: result,
        worst: worst,
        worstLoss: worstLoss,
        labels: labels,
        benchmark: benchmark
      };
    }

    function buildReport() {
      if (!current) render();
      var c = current;
      var lines = [];
      lines.push('تقرير اختبار الصدمات — ChaosForge (نموذج توضيحي)');
      lines.push('الحكم: ' + c.verdict.title);
      lines.push('النتيجة المتوقعة: ' + (c.result.profit >= 0 ? 'ربح ' : 'خسارة ') + fmt(c.result.profit) + (c.result.revenue > 0 ? ' (هامش ' + pct(c.result.margin) + ')' : ''));
      lines.push('الإيراد بعد الصدمات: ' + fmt(c.result.revenue));
      lines.push('التكلفة بعد الصدمات: ' + fmt(c.result.cost));
      lines.push('الصدمات المفعّلة: ' + (c.labels.length ? c.labels.join('، ') : 'لا شيء'));
      if (c.benchmark) lines.push('مرجع السوق: ' + c.benchmark.name + ' (' + c.benchmark.period + '، ' + c.benchmark.move.toFixed(2) + '%) ' + (c.benchmark.applied ? 'مُطبّق على الإيراد' : 'للمقارنة فقط'));
      lines.push('أسوأ سيناريو (كل الصدمات معاً): ' + (c.worstLoss > 0 ? 'خسارة ' + fmt(c.worstLoss) : 'لا خسارة'));
      lines.push('الأرقام توضيحية وليست نموذجاً مالياً حقيقياً.');
      return lines.join('\n');
    }

    function setStatus(text, isError) {
      statusEl.textContent = text;
      statusEl.style.color = isError ? '#F04438' : '';
      window.clearTimeout(statusTimer);
      statusTimer = window.setTimeout(function () {
        statusEl.textContent = '';
        statusEl.style.color = '';
      }, 3200);
    }

    function copyReport() {
      var text = buildReport();
      var done = function () {
        copyBtn.textContent = 'تم النسخ';
        copyBtn.setAttribute('data-done', '1');
        setStatus('نُسخ التقرير إلى الحافظة.', false);
        window.setTimeout(function () {
          copyBtn.textContent = 'نسخ التقرير';
          copyBtn.removeAttribute('data-done');
        }, 2200);
      };
      var fallback = function () {
        fallbackEl.hidden = false;
        fallbackEl.value = text;
        fallbackEl.focus();
        fallbackEl.select();
        var ok = false;
        try {
          ok = document.execCommand('copy');
        } catch (e) {
          ok = false;
        }
        if (ok) {
          done();
        } else {
          setStatus('لم يسمح المتصفح بالنسخ التلقائي — النص محدَّد بالأسفل، انسخه يدوياً.', true);
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    }

    for (var i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener('click', function () {
        var name = this.getAttribute('data-preset');
        var preset = PRESETS[name];
        if (!preset) return;
        costEl.value = String(preset.cost);
        revenueEl.value = String(preset.revenue);
        markPreset(name);
        render();
      });
    }

    for (var j = 0; j < shockBtns.length; j++) {
      shockBtns[j].addEventListener('click', function () {
        var key = this.getAttribute('data-shock');
        if (!SHOCKS[key]) return;
        active[key] = !active[key];
        this.setAttribute('aria-pressed', active[key] ? 'true' : 'false');
        this.querySelector('.cfs-box').textContent = active[key] ? '✓' : '';
        render();
      });
    }

    function onEdit() {
      markPreset('');
      render();
    }
    costEl.addEventListener('input', onEdit);
    revenueEl.addEventListener('input', onEdit);
    costEl.addEventListener('change', onEdit);
    revenueEl.addEventListener('change', onEdit);
    copyBtn.addEventListener('click', copyReport);
    document.addEventListener('chaos-benchmark', render);

    render();
  }

  init(document.getElementById(SECTION_ID));
})();
