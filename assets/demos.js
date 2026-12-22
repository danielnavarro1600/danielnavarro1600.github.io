// Las tres demostraciones de la web: el modelo de planificación, la
// comparación de tiempos del primer caso y el mapa de madurez del segundo.
// Los textos que escriben están en el HTML de cada página (#simText y los
// atributos data-). Las cifras del modelo y los niveles del mapa son
// inventados, y la página lo dice.

(function () {
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const lang = document.documentElement.lang === 'es' ? 'es-ES' : 'en-GB';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const formats = [0, 1, 2].map(d => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }));
  const percent = new Intl.NumberFormat(lang, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const num = (n, d = 1) => {
    const r = Math.abs(n) < 0.5 * Math.pow(10, -d) ? 0 : n;      // nunca «−0,0»
    return formats[d].format(r).replace('-', '−');
  };
  const signed = (n, d = 1) => (num(n, d) !== num(0, d) && n > 0 ? '+' : '') + num(n, d);
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);

  // =======================================================
  // EL MODELO
  // Presupuesto: 120.000 unidades a 250 €, con un coste de 140 €. El
  // forecast aplica las palancas y el puente reparte la diferencia sin
  // residuo: volumen a margen de presupuesto, y precio y coste a volumen
  // de forecast.
  // =======================================================
  (function initModel() {
    const section = $('#model'), form = $('#simLevers');
    if (!section || !form) return;
    const T = JSON.parse($('#simText').textContent);
    const money = (n) => fill(T.money, { n: num(n) }).replace('€−', '−€');

    const BASE = { units: 120000, price: 250, cost: 140, fixed: 7.4, da: 1.6, years: 8, lostShare: 0.06 };
    const calc = (v) => {
      const units = BASE.units * (1 + v.volume / 100), price = BASE.price * (1 + v.price / 100), cost = BASE.cost * (1 + v.cost / 100);
      const sales = units * price / 1e6, cogs = units * cost / 1e6, da = BASE.da + v.capex / BASE.years;
      return { units, price, cost, sales, cogs, gross: sales - cogs, fixed: BASE.fixed, da, ebit: sales - cogs - BASE.fixed - da };
    };
    const zero = { volume: 0, price: 0, cost: 0, capex: 0 };
    const plan = calc(zero);

    let levers = { ...zero }, traced = 'sales', broken = false;
    const inputs = Object.fromEntries(Object.keys(zero).map(k => [k, form.elements[k]]));
    const rows = Object.fromEntries($$('#simRows tr').map(tr => [tr.dataset.row, tr]));
    const bars = Object.fromEntries($$('#simBridge [data-bar]').map(el => [el.dataset.bar, el]));
    const trace = $('#simTrace'), nodes = Object.fromEntries($$('li', trace).map(li => [li.dataset.node, li]));
    const find = $('#traceFind');

    function current() {
      const f = calc(levers);
      f.source = f.sales;                                     // lo que hay en origen
      if (broken) {                                           // la 705 no llega al modelo
        f.sales *= 1 - BASE.lostShare;
        f.gross = f.sales - f.cogs;
        f.ebit = f.gross - f.fixed - f.da;
      }
      return f;
    }

    // Efectos de cada palanca; suman exactamente la diferencia.
    function effects(f) {
      return {
        volume: (f.units - plan.units) * (plan.price - plan.cost) / 1e6,
        price: (f.price - plan.price) * f.units / 1e6,
        cost: -(f.cost - plan.cost) * f.units / 1e6,
        capex: -(f.da - plan.da)
      };
    }

    function drawBridge(f, e) {
      const steps = [['budget', 0, plan.ebit]];
      let at = plan.ebit;
      ['volume', 'price', 'cost', 'capex'].forEach(k => { steps.push([k, at, at + e[k]]); at += e[k]; });
      steps.push(['forecast', 0, at]);
      const lo = Math.min(0, ...steps.map(s => Math.min(s[1], s[2]))), hi = Math.max(...steps.map(s => Math.max(s[1], s[2])), 6);
      const pct = (v) => (v - lo) / (hi - lo) * 88;            // deja sitio arriba para la cifra
      steps.forEach(([k, a, b]) => {
        const el = bars[k], total = k === 'budget' || k === 'forecast', d = b - a;
        el.style.setProperty('--b', pct(Math.min(a, b)) + '%');
        el.style.setProperty('--h', Math.abs(pct(b) - pct(a)) + '%');
        el.style.setProperty('--t', pct(Math.max(a, b)) + '%');
        el.classList.toggle('is-up', !total && d > 0.0499);
        el.classList.toggle('is-down', !total && d < -0.0499);
        $('b', el).textContent = total ? num(b) : signed(d);
      });
    }

    function drawTrace(f) {
      if (broken) return;
      const r = T.rows[traced];
      const v = {
        src: money(f.source), u: num(f.units, 0), p: num(f.price, 2), c: num(f.cost, 2), x: money(levers.capex), base: money(BASE.da),
        sales: num(f.sales), cogs: num(f.cogs), gross: num(f.gross), fixed: num(f.fixed), da: num(f.da)
      };
      $('#traceTitle').textContent = fill(T.trace, { row: $('th', rows[traced]).textContent, n: money(f[traced]) });
      $('span', nodes.source).textContent = fill(r.source || T.calc, v);
      $('span', nodes.map).textContent = fill(r.map || T.calc, v);
      $('span', nodes.rule).textContent = fill(r.rule, v);
      $('span', nodes.report).textContent = T.report;
    }

    function update() {
      const f = current(), e = effects(calc(levers));
      Object.entries(inputs).forEach(([k, el]) => {
        const min = +el.min, max = +el.max;
        el.style.setProperty('--at', (levers[k] - min) / (max - min) * 100 + '%');
        el.style.setProperty('--from', (0 - min) / (max - min) * 100 + '%');
        const text = k === 'capex' ? money(levers[k]) : signed(levers[k], levers[k] % 1 ? 1 : 0) + (lang === 'es-ES' ? ' %' : '%');
        el.parentNode.querySelector('output').textContent = text;
        el.setAttribute('aria-valuetext', text);
      });

      $('#simEbit').textContent = num(f.ebit);
      const d = f.ebit - plan.ebit, delta = $('#simDelta');
      const share = percent.format(f.ebit / f.sales).replace('-', '−');
      delta.textContent = fill(T.margin, { m: share });
      delta.className = 'sim-figure-d ' + (d > 0.0499 ? 'is-up' : d < -0.0499 ? 'is-down' : '');

      const real = calc(levers).ebit - plan.ebit;
      const top = Object.keys(e).reduce((a, b) => Math.abs(e[b]) > Math.abs(e[a]) ? b : a);
      const moved = Object.values(levers).some(Boolean);
      const key = !moved ? 'flat' : f.ebit < -0.0499 ? 'loss' : Math.abs(real) < 0.05 ? 'even' : real > 0 ? 'up' : 'down';
      if (!broken) $('#simSay').textContent = fill(T.say[key], { d: num(Math.abs(real)), k: T.drivers[top] });

      drawBridge(calc(levers), e);

      Object.entries(rows).forEach(([k, tr]) => {
        const cells = $$('td', tr), btn = $('button', tr), diff = f[k] - plan[k];
        cells[0].textContent = num(plan[k]);
        btn.textContent = num(f[k]);
        btn.setAttribute('aria-pressed', String(!broken && k === traced));
        cells[2].textContent = signed(diff);
        const isCost = k === 'cogs' || k === 'fixed' || k === 'da';
        cells[2].className = (isCost ? diff > 0.0499 : diff < -0.0499) ? 'is-down-t' : '';
      });

      const check = $('#simCheck'), gap = f.source - f.sales;
      check.classList.toggle('is-bad', broken);
      $('b', check).textContent = broken ? fill(T.check.bad, { n: money(gap) }) : T.check.ok;
      if (broken) $('#traceTitle').textContent = fill(T.hunt.title, { n: money(gap) });
      drawTrace(f);
    }

    // ---- El descuadre: un registro sin destino, y hay que encontrarlo ----
    function setBroken(on, solved) {
      broken = on;
      if (solved) traced = 'sales';
      trace.classList.toggle('is-hunt', on);
      Object.values(nodes).forEach(li => {
        const b = $('button', li);
        b.disabled = !on;
        b.classList.remove('is-clear', 'is-culprit');
        b.setAttribute('aria-pressed', 'false');
        if (on) $('span', li).textContent = '';
      });
      $('#simBreak').textContent = on ? T.break.off : T.break.on;
      find.textContent = on ? T.hunt.start : solved ? T.hunt.won : '';
      update();
      if (on) $('#simSay').textContent = $('#traceTitle').textContent;
    }

    Object.entries(nodes).forEach(([name, li]) => $('button', li).addEventListener('click', () => {
      if (!broken) return;
      const btn = $('button', li), f = current();
      $$('button[aria-pressed="true"]', trace).forEach(b => b.setAttribute('aria-pressed', 'false'));
      btn.setAttribute('aria-pressed', 'true');
      btn.classList.add(name === 'map' ? 'is-culprit' : 'is-clear');
      find.textContent = fill(T.hunt[name], { src: money(f.source) });
      if (name === 'map') {
        const fix = document.createElement('button');
        fix.type = 'button';
        fix.className = 'btn btn--gold';
        fix.textContent = T.hunt.fix;
        fix.addEventListener('click', () => { setBroken(false, true); $('button', rows.sales).focus({ preventScroll: true }); });
        find.append(' ', fix);
      }
    }));

    $('#simBreak').addEventListener('click', () => {
      setBroken(!broken);
      if (broken) trace.scrollIntoView({ block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
    });

    Object.entries(rows).forEach(([k, tr]) => $('button', tr).addEventListener('click', () => {
      if (broken) return;
      traced = k;
      find.textContent = '';
      update();
      trace.scrollIntoView({ block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
    }));

    const presets = $$('.sim-presets button', form);
    form.addEventListener('input', () => {
      Object.keys(levers).forEach(k => { levers[k] = Number(inputs[k].value); });
      presets.forEach(b => b.classList.remove('is-on'));
      update();
    });
    // Las situaciones y «volver al presupuesto» deslizan las palancas hasta
    // su sitio, para que se vea qué se ha movido.
    let raf = 0;
    function slideTo(target) {
      cancelAnimationFrame(raf);
      const from = { ...levers }, start = performance.now(), dur = reduce.matches ? 0 : 520;
      const step = (now) => {
        const t = dur ? Math.min((now - start) / dur, 1) : 1, k = 1 - Math.pow(1 - t, 3);
        Object.keys(levers).forEach(n => {
          const st = Number(inputs[n].step);
          levers[n] = t === 1 ? target[n] : Math.round((from[n] + (target[n] - from[n]) * k) / st) * st;
          inputs[n].value = levers[n];
        });
        update();
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    presets.forEach(b => b.addEventListener('click', () => {
      const [volume, price, cost, capex] = b.dataset.set.split(',').map(Number);
      presets.forEach(o => o.classList.toggle('is-on', o === b));
      slideTo({ volume, price, cost, capex });
    }));
    form.addEventListener('reset', (e) => { e.preventDefault(); presets.forEach(o => o.classList.remove('is-on')); slideTo({ ...zero }); });
    form.addEventListener('submit', (e) => e.preventDefault());

    section.hidden = false;
    update();
    // La primera vez que se ve, las palancas se mueven solas a una de las
    // situaciones: enseña qué hace el modelo sin explicarlo.
    new IntersectionObserver((entries, obs) => {
      if (!entries[0].isIntersecting) return;
      obs.disconnect();
      if (Object.values(levers).every(v => v === 0) && !broken) presets[presets.length - 1].click();
    }, { threshold: 0.6 }).observe($('.sim-out', section));
  })();

  // =======================================================
  // LA COMPARACIÓN DE TIEMPOS
  // Las tres barras avanzan a la misma velocidad y cada una se para en su
  // tiempo: el visitante espera 10 segundos por la primera.
  // =======================================================
  (function initRace() {
    const race = $('#race'), run = $('#raceRun');
    if (!race || !run || reduce.matches) return;
    const lanes = $$('.race-lanes li', race).map(li => ({ s: Number(li.dataset.seconds), bar: $('i', li), out: $('.race-time', li), label: $('.race-time', li).textContent }));
    const longest = Math.max(...lanes.map(l => l.s));
    let raf = 0;
    run.hidden = false;
    run.addEventListener('click', () => {
      cancelAnimationFrame(raf);
      const start = performance.now();
      const step = (now) => {
        const t = (now - start) / 1000;
        lanes.forEach(l => {
          const e = Math.min(t, l.s);
          l.bar.style.setProperty('--p', e / l.s);
          l.out.textContent = t >= l.s && l.s < longest ? l.label : num(e) + ' s';
        });
        if (t < longest) { raf = requestAnimationFrame(step); return; }
        run.textContent = run.dataset.labelAgain;
        run.disabled = false;
      };
      run.disabled = true;
      raf = requestAnimationFrame(step);
    });
  })();

  // =======================================================
  // EL MAPA DE MADUREZ
  // 9 dominios × 3 palancas, con niveles del 1 al 5. El radar pinta la
  // media de cada dominio frente a un objetivo de 4.
  // =======================================================
  (function initHeat() {
    const grid = $('#heatGrid'), radar = $('#heatRadar'), say = $('#heatSay');
    if (!grid || !radar) return;
    const GOAL = 4, R = 100;
    const names = grid.dataset.levers.split('|');
    const data = grid.dataset.levels.split(';').map(r => r.split(',').map(Number));
    const cells = [];

    const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; s.setAttribute('aria-hidden', 'true'); grid.append(s); };
    span('corner', '');
    data[0].forEach((_, d) => span('', d + 1));
    data.forEach((row, l) => {
      span('lever-name', names[l]);
      row.forEach((_, d) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.tabIndex = l + d === 0 ? 0 : -1;
        b.addEventListener('click', () => { data[l][d] = data[l][d] % 5 + 1; draw(); });
        b.addEventListener('focus', () => cells.flat().forEach(c => { c.tabIndex = c === b ? 0 : -1; }));
        // Una sola parada de tabulador; dentro, se recorre con las flechas.
        b.addEventListener('keydown', (e) => {
          const move = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
          const next = move && cells[l + move[0]] && cells[l + move[0]][d + move[1]];
          if (next) { e.preventDefault(); next.focus(); }
        });
        (cells[l] = cells[l] || []).push(b);
        grid.append(b);
      });
    });

    const at = (d, v) => { const a = d / 9 * Math.PI * 2 - Math.PI / 2, r = v / 5 * R; return (Math.cos(a) * r).toFixed(1) + ',' + (Math.sin(a) * r).toFixed(1); };
    const ring = (v) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(d => at(d, v)).join(' ');
    radar.innerHTML = [1, 2, 3, 5].map(v => `<polygon class="ring" points="${ring(v)}"/>`).join('') +
      `<polygon class="area"/><polygon class="goal" points="${ring(GOAL)}"/>` +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map(d => { const [x, y] = at(d, 5.75).split(','); return `<text x="${x}" y="${y}">${d + 1}</text>`; }).join('');

    function draw() {
      cells.forEach((row, l) => row.forEach((b, d) => {
        const n = data[l][d];
        b.dataset.n = n;
        b.textContent = n;
        b.setAttribute('aria-label', fill(grid.dataset.cell, { d: d + 1, l: names[l], n }));
      }));
      const avg = data[0].map((_, d) => (data[0][d] + data[1][d] + data[2][d]) / 3);
      $('.area', radar).setAttribute('points', avg.map((v, d) => at(d, v)).join(' '));
      const gaps = avg.map(v => GOAL - v), worst = gaps.indexOf(Math.max(...gaps));
      say.textContent = gaps[worst] > 0.01 ? fill(say.dataset.gap, { d: worst + 1, g: num(gaps[worst]) }) : say.dataset.done;
    }
    draw();
  })();
})();
