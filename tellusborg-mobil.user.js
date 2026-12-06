// ==UserScript==
// @name         Tellusborg mobil
// @description  Mobilvänlig bokningsvy för boka.tellusborg.com
// @version      2.1
// @namespace    https://github.com/Leandertz/easy-ui-boka-tvattstuga
// @homepageURL  https://github.com/Leandertz/easy-ui-boka-tvattstuga
// @downloadURL  https://raw.githubusercontent.com/Leandertz/easy-ui-boka-tvattstuga/main/tellusborg-mobil.user.js
// @updateURL    https://raw.githubusercontent.com/Leandertz/easy-ui-boka-tvattstuga/main/tellusborg-mobil.user.js
// @license      MIT
// @match        https://boka.tellusborg.com/*
// @run-at       document-end
// @inject-into  page
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  if (window.__tbMobil) return;
  window.__tbMobil = true;

  /* ================= Inställningar ================= */

  // group 'tvatt' = knappar i raden, group 'fritid' = menyn "Fritid ▾" längst till höger.
  const VIEWS = [
    { id: 'tvatt',   label: 'Tvätt 1&2', res: ['Tvättstuga 01', 'Tvättstuga 02'], group: 'tvatt' },
    { id: 'spontan', label: 'Spontan',   res: ['Spontantvätt'], group: 'tvatt' },
    { id: 'grov',    label: 'Grov',      res: ['Grovtvätt'],    group: 'tvatt' },
    { id: 'mangel',  label: 'Mangel',    res: ['Mangel'],       group: 'tvatt' },
    { id: 'gym',     label: 'Gym',       res: ['Gym'],          group: 'fritid' },
    { id: 'relax',   label: 'Relax',     res: ['Relax'],        group: 'fritid' },
    { id: 'dusch',   label: 'Dusch',     res: ['Dusch'],        group: 'fritid' },
  ];
  const FRITID_LABEL = 'Fritid';
  const DAYS_AHEAD = 14;              // dagar som visas från början
  const SCHEDULE_MAX_AGE = 5 * 60e3;  // hur länge schemat återanvänds (ms)

  /* ================= Hjälpfunktioner ================= */

  const WD = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
  const MO = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const today = () => ymd(new Date());
  const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const hm = min => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shortRes = r => r.replace(/^Tvättstuga\s*/i, '');
  const joinSv = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' och ' + a[a.length - 1];
  const $ = (sel, root = document) => root.querySelector(sel);
  function dayLabel(s) {
    const t = today();
    if (s === t) return 'Idag';
    if (s === addDays(t, 1)) return 'Imorgon';
    const d = parseYmd(s);
    return `${cap(WD[d.getDay()])} ${d.getDate()} ${MO[d.getMonth()].slice(0, 3)}`;
  }
  const dayLong = s => { const d = parseYmd(s); return `${cap(WD[d.getDay()])} ${d.getDate()} ${MO[d.getMonth()]}`; };
  const dayShort = s => { const d = parseYmd(s); return `${cap(WD[d.getDay()].slice(0, 3))} ${d.getDate()}/${d.getMonth() + 1}`; };

  function mkStore(area, prefix) {
    return {
      get(k, d) { try { const v = area().getItem(prefix + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
      set(k, v) { try { area().setItem(prefix + k, JSON.stringify(v)); } catch (e) { /* ignorera */ } },
      del(k) { try { area().removeItem(prefix + k); } catch (e) { /* ignorera */ } },
    };
  }
  const store = mkStore(() => localStorage, 'tb.');
  const sess = mkStore(() => sessionStorage, 'tb.');

  /* ================= Sidans API ================= */

  function api(endpoint, body) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Inget svar från servern')), 15000);
      try {
        window.Ajax.post(window.apiUrl + endpoint, body == null ? '' : JSON.stringify(body), true,
          d => { clearTimeout(timer); resolve(d); },
          e => { clearTimeout(timer); reject(new Error('Servern svarade med fel' + (e && e.status ? ' (' + e.status + ')' : ''))); });
      } catch (e) { clearTimeout(timer); reject(e); }
    });
  }
  // Sidans laddningssnurra ska inte synas ovanpå mobilvyn
  function hideSiteOverlay() { try { window.jQuery.LoadingOverlay('hide', true); } catch (e) { /* ignorera */ } }

  const DENIED = {
    1: 'Passet ligger utanför bokningsperioden.',
    2: 'Du har inga fler bokningar kvar just nu.',
    3: 'Passet har redan passerat.',
    4: 'Passet är inte längre ledigt.',
    5: 'Bokningen kan inte avbokas.',
    6: 'Passet har redan börjat användas och kan inte avbokas.',
  };

  /* ================= Data ================= */

  const S = {
    units: [],          // [{Id, Name}]
    sched: {},          // Id -> {t, unit}   (schema + veckor)
    resv: {},           // Id -> {Bookings, GreyList}
    owned: [],          // egna bokningar i alla resurser
    view: store.get('view', 'tvatt'),
    onlyFree: store.get('onlyFree', false),
    horizon: DAYS_AHEAD,
    groups: new Map(),
    error: null,
    loading: false,
    token: 0,
    scrollTo: null,
  };
  const view = () => VIEWS.find(v => v.id === S.view) || VIEWS[0];
  const unitByName = n => S.units.find(u => u.Name === n);
  const unitById = id => S.units.find(u => u.Id === id);

  async function getSched(id, force) {
    const c = S.sched[id];
    if (c && !force && Date.now() - c.t < SCHEDULE_MAX_AGE) return c.unit;
    const d = await api('request_booking_view', { reservation_object_id: id });
    const unit = d && d.LaundryUnits && d.LaundryUnits[0];
    if (!unit) throw new Error('Tomt schema');
    S.sched[id] = { t: Date.now(), unit };
    return unit;
  }
  async function getResv(id) {
    const d = await api('request_reservations', { ObjectId: id });
    S.resv[id] = { Bookings: d.Bookings || [], GreyList: d.GreyList || [] };
    return S.resv[id];
  }
  async function getOwned() {
    const d = await api('request_owned_reservations');
    S.owned = (d && d.Bookings) || [];
    return S.owned;
  }

  function dateOf(unit, weekNumber, periodId) {
    const w = unit.WeekList.find(x => x.WeekNumber === weekNumber);
    const day = w && w.WeekDays[Math.floor(periodId / 15)];
    return day ? day.Date : null;
  }
  function periodOf(unit, periodId) {
    const list = unit.SchedulePeriodList[Math.floor(periodId / 15)] || [];
    return list.find(p => p.Id === periodId) || null;
  }

  // Bygg alla pass för en resurs, samma regler som sidan själv använder
  function slotsFor(id) {
    const unit = S.sched[id] && S.sched[id].unit;
    const r = S.resv[id];
    if (!unit || !r) return [];
    const name = unit.Name;
    const out = [];
    const t = today(), now = nowHM();
    for (const w of unit.WeekList) {
      w.WeekDays.forEach((day, di) => {
        for (const p of (unit.SchedulePeriodList[di] || [])) {
          if (w.BreakPointIdStart !== -1 && p.Id < w.BreakPointIdStart) continue; // passerat
          if (w.BreakPointIdStop !== -1 && p.Id > w.BreakPointIdStop) continue;   // inte bokningsbart än
          const date = day.Date, start = hm(p.StartTime), end = hm(p.StopTime);
          if (date < t || (date === t && end <= now)) continue;
          let status = 'free', booking = null, others = 0;
          for (const b of r.Bookings) {
            if (b.WeekNumber !== w.WeekNumber || b.SchedulePeriodId !== p.Id) continue;
            if (b.IsOwned) { status = 'mine'; booking = b; } else others++;
          }
          if (status !== 'mine') {
            if (others >= (unit.ConcurrentReservations || 1)) status = 'taken';
            else if (r.GreyList.indexOf(date) !== -1) status = 'blocked';
          }
          out.push({ unitId: id, res: name, week: w.WeekNumber, periodId: p.Id, date, start, end, status, booking });
        }
      });
    }
    return out;
  }

  /* ================= Stil ================= */

  const CSS = `
  /* --- Sidans egna popup-rutor (i originalvyn): hela skärmen --- */
  .modal{padding:0!important}
  .modal-dialog{width:100vw!important;max-width:none!important;height:100dvh;margin:0!important;transform:none!important}
  .modal-content{height:100%;border:0;border-radius:0;box-shadow:none;display:flex;flex-direction:column}
  .modal-header{position:relative;padding:20px 72px 16px 20px}
  .modal-title{font-size:24px;line-height:1.3}
  .modal-header .close{position:absolute;top:10px;right:10px;width:52px;height:52px;font-size:40px;opacity:.6}
  .modal-body{flex:1;overflow-y:auto;padding:24px 20px;font-size:21px;line-height:1.5}
  .modal-footer{display:flex;flex-direction:column-reverse;gap:12px;padding:16px 20px calc(20px + env(safe-area-inset-bottom));border-top:1px solid #ddd}
  .modal-footer .btn{width:100%;min-height:58px;margin:0!important;font-size:21px;border-radius:12px}

  /* --- Göm originalsidan i mobilvyn --- */
  html.tb-on body>*:not(#tb-root):not(#tb-sheet):not(#tb-toast):not(#tb-busy):not(#tb-back):not(script):not(style){display:none!important}
  html.tb-on .loadingoverlay{display:none!important}
  html.tb-on,html.tb-on body{background:#f2f2f7!important}
  html.tb-on body{margin:0!important;padding:0!important;overflow:auto!important}
  #tb-root,#tb-back{display:none}
  html.tb-on #tb-root{display:block}
  html:not(.tb-on).tb-ready #tb-back{display:block}

  #tb-root,#tb-sheet,#tb-toast,#tb-busy,#tb-back{font-family:-apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:#1c1c1e;-webkit-text-size-adjust:100%;line-height:1.35;color-scheme:light}
  #tb-root *,#tb-sheet *{box-sizing:border-box}
  #tb-root button,#tb-sheet button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
  #tb-root{padding-bottom:calc(40px + env(safe-area-inset-bottom));min-height:100vh;max-width:640px;margin:0 auto}

  .tb-top{position:sticky;top:0;z-index:10;background:rgba(255,255,255,.96);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border-bottom:1px solid #e3e3e8;padding-top:env(safe-area-inset-top)}
  .tb-bar{display:flex;align-items:center;justify-content:space-between;padding:10px 16px 6px}
  .tb-title{font-size:22px;font-weight:700;margin:0}
  .tb-menu{border:0;background:#ececf0;border-radius:10px;width:44px;height:40px;font-size:22px;line-height:1;color:#1c1c1e}
  .tb-chipwrap{position:relative}
  .tb-chips{display:flex;gap:4px;overflow-x:auto;padding:4px 10px 10px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
  .tb-chips::-webkit-scrollbar{display:none}
  .tb-chip{flex:1 0 auto;border:1px solid #d1d1d6;background:#fff;border-radius:999px;padding:9px 7px;font-size:clamp(13px,3.85vw,15px);letter-spacing:-.01em;color:#1c1c1e;white-space:nowrap;text-align:center}
  .tb-chip.on{background:#2f6db5;border-color:#2f6db5;color:#fff}
  .tb-sep{flex:none;width:1px;background:#d1d1d6;margin:6px 1px}
  #tb-pop{display:none;position:absolute;right:12px;top:calc(100% - 4px);z-index:30;min-width:210px;padding:6px;background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.18),0 0 0 1px rgba(0,0,0,.05)}
  #tb-pop.open{display:block}
  #tb-pop button{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:50px;padding:0 14px;border:0;border-radius:10px;background:none;font-size:18px;color:#1c1c1e;text-align:left}
  #tb-pop button.on{background:#e8f0fa;color:#2f6db5;font-weight:600}
  .tb-toggle{display:flex;align-items:center;justify-content:space-between;padding:2px 16px 10px;font-size:16px;margin:0;font-weight:400}
  .tb-switch{-webkit-appearance:none;appearance:none;width:51px;height:31px;border-radius:31px;background:#e0e0e5;position:relative;transition:background .2s;margin:0!important;flex:none;border:0;outline:0;transform:none!important;-webkit-transform:none!important;zoom:1!important}
  .tb-switch::after{content:'';position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:left .2s}
  .tb-switch:checked{background:#34c759}
  .tb-switch:checked::after{left:22px}

  .tb-h{font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:#6b6b70;margin:20px 16px 8px}
  .tb-mine-list{display:flex;gap:8px;overflow-x:auto;padding:0 16px 2px;scrollbar-width:none}
  .tb-mine-list::-webkit-scrollbar{display:none}
  .tb-mine-item{flex:none;background:#fff4d6;border:1px solid #f0c75e;border-radius:12px;padding:10px 14px;font-size:14px;text-align:left;color:#5c4300}
  .tb-mine-item b{display:block;font-size:16px;color:#1c1c1e}
  .tb-day{padding:0 16px}
  .tb-card{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:66px;margin:0 0 8px;padding:12px 16px;border-radius:14px;border:1px solid transparent;text-align:left;background:#fff;color:#1c1c1e}
  .tb-card .t{font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}
  .tb-card .s{font-size:15px;color:#3a3a3c;margin-top:2px}
  .tb-card .i{font-size:22px;font-weight:700;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none}
  .tb-card.free{background:#e5f6ea;border-color:#a6dcb6}
  .tb-card.free .i{background:#34a853;color:#fff}
  .tb-card.mine{background:#fff4d6;border-color:#f0c75e}
  .tb-card.mine .i{background:#e3a008;color:#fff}
  .tb-card.taken,.tb-card.blocked{background:#ececf0;color:#8e8e93;min-height:54px}
  .tb-card.taken .t,.tb-card.blocked .t{font-size:17px;font-weight:500}
  .tb-card.taken .s,.tb-card.blocked .s{color:#8e8e93}
  .tb-card.taken .i,.tb-card.blocked .i{color:#aeaeb2;font-weight:400}
  .tb-card.flash{animation:tbflash 1.2s ease 2}
  @keyframes tbflash{50%{box-shadow:0 0 0 4px #2f6db5}}
  .tb-empty{color:#8e8e93;font-size:15px;padding:2px 2px 6px}
  .tb-more{display:block;width:calc(100% - 32px);margin:18px 16px 0;padding:16px;border-radius:14px;border:1px solid #d1d1d6;background:#fff;font-size:17px;color:#2f6db5}
  .tb-note{margin:12px 16px 0;padding:12px 14px;border-radius:12px;background:#fff;font-size:15px;color:#3a3a3c}
  .tb-note button{margin-top:10px;border:0;background:#2f6db5;color:#fff;border-radius:10px;padding:10px 14px;font-size:15px}
  .tb-loading{color:#8e8e93;padding:24px 16px;font-size:16px}

  #tb-sheet{position:fixed;inset:0;z-index:2147483000;background:#fff;display:none;flex-direction:column}
  #tb-sheet.open{display:flex}
  .tb-sh-head{position:relative;padding:calc(22px + env(safe-area-inset-top)) 72px 16px 20px;border-bottom:1px solid #e3e3e8;font-size:24px;font-weight:700;line-height:1.25}
  .tb-x{position:absolute;right:10px;top:calc(12px + env(safe-area-inset-top));width:52px;height:52px;border:0;border-radius:26px;background:#f2f2f7;font-size:30px;line-height:1;color:#6b6b70}
  .tb-sh-body{flex:1;overflow-y:auto;padding:24px 20px;font-size:21px;line-height:1.5}
  .tb-sh-body p{margin:0 0 14px}
  .tb-sh-body .muted{color:#6b6b70;font-size:17px}
  .tb-sh-foot{display:flex;flex-direction:column;gap:12px;padding:16px 20px calc(20px + env(safe-area-inset-bottom));border-top:1px solid #e3e3e8}
  .tb-btn{width:100%;min-height:58px;border-radius:12px;border:0;font-size:20px;font-weight:600}
  .tb-btn.pri{background:#2f6db5;color:#fff}
  .tb-btn.dan{background:#d93a3a;color:#fff}
  .tb-btn.sec{background:#ececf0;color:#1c1c1e;font-weight:500}

  #tb-toast{position:fixed;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom));z-index:2147483002;max-width:600px;margin:0 auto;background:#1c1c1e;color:#fff;border-radius:14px;padding:14px 16px;font-size:16px;opacity:0;transform:translateY(20px);transition:.25s;pointer-events:none}
  #tb-toast.show{opacity:1;transform:none}
  #tb-busy{position:fixed;inset:0;z-index:2147483001;background:rgba(255,255,255,.92);display:none;align-items:center;justify-content:center;flex-direction:column;gap:16px;font-size:20px}
  #tb-busy.on{display:flex}
  #tb-busy i{width:36px;height:36px;border:4px solid #d1d1d6;border-top-color:#2f6db5;border-radius:50%;animation:tbspin .8s linear infinite}
  @keyframes tbspin{to{transform:rotate(360deg)}}
  #tb-back{position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:2147483000;border:0;border-radius:999px;background:#2f6db5;color:#fff;padding:14px 20px;font-size:17px;font-weight:600;box-shadow:0 4px 14px rgba(0,0,0,.25)}
  `;

  /* ================= Gränssnitt ================= */

  let root, listEl;

  function buildUI() {
    const st = document.createElement('style'); st.id = 'tb-style'; st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'tb-root';
    root.innerHTML = `
      <div class="tb-top">
        <div class="tb-bar"><h1 class="tb-title">Boka</h1><button class="tb-menu" data-act="menu" aria-label="Meny">⋯</button></div>
        <div class="tb-chipwrap"><div class="tb-chips"></div><div id="tb-pop" role="menu"></div></div>
        <label class="tb-toggle"><span>Visa bara lediga pass</span><input type="checkbox" class="tb-switch" id="tb-only"></label>
      </div>
      <div class="tb-mine"></div>
      <div class="tb-list"></div>`;
    document.body.appendChild(root);
    listEl = root.querySelector('.tb-list');
    for (const id of ['tb-sheet', 'tb-toast']) { const e = document.createElement('div'); e.id = id; document.body.appendChild(e); }
    const busyEl = document.createElement('div'); busyEl.id = 'tb-busy'; busyEl.innerHTML = '<i></i><span></span>'; document.body.appendChild(busyEl);
    const back = document.createElement('button'); back.id = 'tb-back'; back.textContent = '📱 Mobilvy'; back.onclick = () => setOrig(false); document.body.appendChild(back);
    root.addEventListener('click', onRootClick);
    // Stäng Fritid-menyn vid tryck utanför den
    // (trycket "äts upp" så att man inte råkar välja ett pass samtidigt)
    document.addEventListener('click', e => {
      const p = root.querySelector('#tb-pop');
      if (!p.classList.contains('open') || e.target.closest('#tb-pop,[data-act="fritid"]')) return;
      e.preventDefault(); e.stopPropagation();
      closePop();
    }, true);
    root.querySelector('#tb-only').addEventListener('change', e => { S.onlyFree = e.target.checked; store.set('onlyFree', S.onlyFree); renderList(); });
    document.documentElement.classList.add('tb-ready');
  }

  function renderChips() {
    const v = view();
    const chip = x => `<button class="tb-chip${x.id === v.id ? ' on' : ''}" data-view="${x.id}">${esc(x.label)}</button>`;
    const fritid = VIEWS.filter(x => x.group === 'fritid');
    const frOn = fritid.find(x => x.id === v.id);
    root.querySelector('.tb-chips').innerHTML =
      VIEWS.filter(x => x.group === 'tvatt').map(chip).join('') +
      `<span class="tb-sep"></span><button class="tb-chip tb-fritid${frOn ? ' on' : ''}" data-act="fritid" aria-haspopup="menu">${esc(frOn ? frOn.label : FRITID_LABEL)} ▾</button>`;
    root.querySelector('#tb-pop').innerHTML = fritid.map(x =>
      `<button role="menuitem" class="${x.id === v.id ? 'on' : ''}" data-view="${x.id}">${esc(x.label)}<span>${x.id === v.id ? '✓' : ''}</span></button>`).join('');
    root.querySelector('#tb-only').checked = S.onlyFree;
  }
  function togglePop() { root.querySelector('#tb-pop').classList.toggle('open'); }
  function closePop() { const p = root && root.querySelector('#tb-pop'); if (p) p.classList.remove('open'); }

  function mineList() {
    const t = today(), now = nowHM();
    return S.owned.map(b => {
      const c = S.sched[b.ObjectId];
      const u = unitById(b.ObjectId);
      if (!c) return null;
      const date = dateOf(c.unit, b.WeekNumber, b.SchedulePeriodId);
      const p = periodOf(c.unit, b.SchedulePeriodId);
      if (!date || !p) return null;
      return { res: u ? u.Name : c.unit.Name, unitId: b.ObjectId, date, start: hm(p.StartTime), end: hm(p.StopTime) };
    }).filter(m => m && (m.date > t || (m.date === t && m.end > now)))
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  }

  function renderMine() {
    const mine = mineList();
    S.mine = mine;
    root.querySelector('.tb-mine').innerHTML = mine.length
      ? `<div class="tb-h">Dina bokningar</div><div class="tb-mine-list">${mine.map((m, i) =>
        `<button class="tb-mine-item" data-mine="${i}"><b>${esc(dayShort(m.date))} ${m.start}–${m.end}</b>${esc(m.res)}</button>`).join('')}</div>`
      : '';
  }

  function merged(slots) {
    const map = new Map();
    for (const s of slots) {
      const k = s.date + '|' + s.start;
      if (!map.has(k)) map.set(k, { key: k, date: s.date, start: s.start, end: s.end, items: [] });
      map.get(k).items.push(s);
    }
    return [...map.values()].map(g => {
      g.mine = g.items.filter(i => i.status === 'mine');
      g.free = g.items.filter(i => i.status === 'free');
      g.status = g.mine.length ? 'mine' : g.free.length ? 'free' : g.items.every(i => i.status === 'blocked') ? 'blocked' : 'taken';
      return g;
    }).sort((a, b) => a.key.localeCompare(b.key));
  }

  function renderList() {
    const v = view();
    const multi = v.res.length > 1;
    const ids = v.res.map(unitByName).filter(Boolean).map(u => u.Id);
    if (S.error) {
      listEl.innerHTML = `<div class="tb-note">Kunde inte hämta tiderna: ${esc(S.error)}.<br>Du kan ha blivit utloggad.<br><button data-act="reload">Ladda om sidan</button></div>`;
      return;
    }
    if (!ids.every(id => S.sched[id] && S.resv[id])) { listEl.innerHTML = '<div class="tb-loading">Hämtar tider…</div>'; return; }

    const t = today(), last = addDays(t, S.horizon - 1);
    const all = ids.flatMap(slotsFor);
    const groups = merged(all);
    S.groups = new Map(groups.map(g => [g.key, g]));
    // Sista dagen som går att boka över huvud taget (bokningsfönstret)
    const lastAvail = all.reduce((m, s) => s.date > m ? s.date : m, t);

    let html = '';
    for (let d = t; d <= last && d <= lastAvail; d = addDays(d, 1)) {
      const gs = groups.filter(g => g.date === d);
      const vis = S.onlyFree ? gs.filter(g => g.status === 'free' || g.status === 'mine') : gs;
      html += `<div class="tb-h">${esc(dayLabel(d))}</div><div class="tb-day">`;
      if (!gs.length) html += `<div class="tb-empty">${d === t ? 'Inga fler pass idag' : 'Inga bokningsbara pass'}</div>`;
      else if (!vis.length) html += '<div class="tb-empty">Inga lediga pass</div>';
      else html += vis.map(g => card(g, multi)).join('');
      html += '</div>';
    }
    if (last < lastAvail) html += '<button class="tb-more" data-act="more">Visa en vecka till</button>';
    listEl.innerHTML = html;

    if (S.scrollTo) {
      const el = listEl.querySelector(`[data-k="${S.scrollTo}"]`);
      S.scrollTo = null;
      if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }
    }
  }

  function card(g, multi) {
    let sub, icon;
    if (g.status === 'mine') {
      const started = g.mine.some(i => i.booking && i.booking.IsStarted);
      sub = (started ? 'Din bokning · pågår' : 'Din bokning') + (multi ? ' · ' + joinSv(g.mine.map(i => shortRes(i.res))) : '');
      icon = '✓';
    } else if (g.status === 'free') { sub = 'Ledigt' + (multi ? ' i ' + joinSv(g.free.map(i => shortRes(i.res))) : ''); icon = '+'; }
    else if (g.status === 'blocked') { sub = 'Spärrat'; icon = '⊘'; }
    else { sub = 'Upptaget'; icon = '⊘'; }
    const off = g.status === 'taken' || g.status === 'blocked';
    return `<button class="tb-card ${g.status}" data-k="${g.key}"${off ? ' disabled' : ''}>` +
      `<span><div class="t">${g.start}–${g.end}</div><div class="s">${esc(sub)}</div></span><span class="i">${icon}</span></button>`;
  }

  function onRootClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.view) { closePop(); return selectView(b.dataset.view); }
    if (b.dataset.k) {
      const g = S.groups.get(b.dataset.k);
      if (g && g.status === 'free') openBook(g);
      else if (g && g.status === 'mine') openMine(g);
      return;
    }
    if (b.dataset.mine != null) {
      const m = S.mine[+b.dataset.mine];
      if (!m) return;
      const target = view().res.includes(m.res) ? view() : VIEWS.find(x => x.res.includes(m.res));
      if (!target) return;
      S.scrollTo = m.date + '|' + m.start;
      if (parseYmd(m.date) - parseYmd(addDays(today(), S.horizon - 1)) > 0) S.horizon = Math.round((parseYmd(m.date) - parseYmd(today())) / 864e5) + 1;
      if (target.id === view().id) renderList(); else selectView(target.id);
      return;
    }
    switch (b.dataset.act) {
      case 'fritid': return togglePop();
      case 'menu': return openMenu();
      case 'more': S.horizon += 7; return renderList();
      case 'reload': return location.reload();
    }
  }

  function selectView(id) {
    S.view = id; store.set('view', id);
    renderChips();
    renderList();
    loadView();
  }

  /* ================= Laddning ================= */

  async function loadView(opts = {}) {
    const token = ++S.token;
    const ids = view().res.map(unitByName).filter(Boolean).map(u => u.Id);
    try {
      S.error = null;
      await Promise.all(ids.map(async id => { await getSched(id, opts.force); await getResv(id); }));
      if (token !== S.token) return;
      renderList();
    } catch (e) {
      if (token !== S.token) return;
      S.error = e.message;
      renderList();
    } finally { hideSiteOverlay(); }
  }

  async function loadMine() {
    try {
      await getOwned();
      await Promise.all([...new Set(S.owned.map(b => b.ObjectId))].map(id => getSched(id)));
      renderMine();
    } catch (e) { /* listan med egna bokningar är inte kritisk */ } finally { hideSiteOverlay(); }
  }

  function refreshAll(force) {
    S.lastRefresh = Date.now();
    loadView({ force });
    loadMine();
  }

  /* ================= Popup-rutor ================= */

  function sheet({ title, body, buttons }) {
    const el = $('#tb-sheet');
    el.innerHTML = `<div class="tb-sh-head">${esc(title)}<button class="tb-x" aria-label="Stäng">×</button></div><div class="tb-sh-body">${body}</div><div class="tb-sh-foot"></div>`;
    const foot = el.querySelector('.tb-sh-foot');
    for (const b of buttons) {
      const x = document.createElement('button');
      x.className = 'tb-btn ' + (b.cls || 'sec');
      x.textContent = b.label;
      x.onclick = () => { closeSheet(); if (b.onClick) b.onClick(); };
      foot.appendChild(x);
    }
    el.querySelector('.tb-x').onclick = closeSheet;
    el.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
  }
  function closeSheet() { $('#tb-sheet').classList.remove('open'); document.documentElement.style.overflow = ''; }

  function remainingText(items) {
    const parts = items.map(i => {
      const u = S.sched[i.unitId] && S.sched[i.unitId].unit;
      return u && typeof u.RemainingBookingsForPeriod === 'number' ? u.RemainingBookingsForPeriod : null;
    }).filter(n => n != null);
    if (!parts.length) return '';
    const n = Math.min(...parts);
    return `<p class="muted">Du kan boka ${n} pass till under perioden.</p>`;
  }

  function openBook(g) {
    const multi = view().res.length > 1;
    const buttons = g.free.map(i => ({ label: multi ? `Boka ${i.res}` : 'Boka', cls: 'pri', onClick: () => book(i) }));
    buttons.push({ label: 'Avbryt' });
    sheet({
      title: multi ? 'Boka tvättstuga' : `Boka ${g.free[0].res}`,
      body: `<p>${esc(dayLong(g.date))}<br><b>${g.start} – ${g.end}</b></p>` +
        (multi && g.free.length > 1 ? '<p class="muted">Välj tvättstuga:</p>' : '') + remainingText(g.free),
      buttons,
    });
  }
  function openMine(g) {
    const multi = view().res.length > 1;
    const buttons = g.mine.map(i => ({ label: multi ? `Avboka ${i.res}` : 'Avboka', cls: 'dan', onClick: () => cancel(i) }));
    buttons.push({ label: 'Stäng' });
    sheet({
      title: 'Din bokning',
      body: `<p><b>${esc(g.mine.map(i => i.res).join(', '))}</b><br>${esc(dayLong(g.date))}<br><b>${g.start} – ${g.end}</b></p>`,
      buttons,
    });
  }
  function openMenu() {
    const buttons = [
      { label: 'Uppdatera', onClick: () => { S.sched = {}; S.resv = {}; renderList(); refreshAll(true); } },
      { label: 'Visa originalsidan', onClick: () => setOrig(true) },
    ];
    const lo = document.getElementById('logout_sidebar_button');
    if (lo) buttons.push({ label: 'Logga ut', cls: 'dan', onClick: () => lo.click() });
    buttons.push({ label: 'Stäng' });
    sheet({ title: 'Meny', body: '<p class="muted">Mobilvyn kommer från skriptet "Tellusborg mobil". Originalsidan finns kvar och nås här.</p>', buttons });
  }

  function toast(msg, ms = 3500) {
    const el = $('#tb-toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('show'), ms);
  }
  function busy(msg) {
    const el = $('#tb-busy');
    if (!msg) { el.classList.remove('on'); return; }
    el.querySelector('span').textContent = msg;
    el.classList.add('on');
  }
  function setOrig(on) {
    if (on) {
      sess.set('orig', 1);
      document.documentElement.classList.remove('tb-on');
      // Låt sidan själv läsa in de senaste bokningarna
      try { const u = window.bookingViewModel.selectedLaundryUnit(); if (u) { u.WeekList = null; window.bookingViewModel.loadLaundryUnit(u); } } catch (e) { /* ignorera */ }
    } else {
      sess.del('orig');
      document.documentElement.classList.add('tb-on');
      refreshAll(false);
    }
    window.scrollTo(0, 0);
  }

  /* ================= Boka / avboka ================= */

  async function book(i) {
    busy('Bokar…');
    try {
      const r = await api('request_booking', { weekNumber: i.week, ObjectId: i.unitId, SchedulePeriodId: i.periodId, Date: i.date });
      if (r && r.Bookings) S.resv[i.unitId] = { Bookings: r.Bookings, GreyList: r.GreyList || [] };
      if (r && r.Result === 0) {
        toast(`✓ Bokat: ${i.res}, ${dayShort(i.date)} ${i.start}–${i.end}`);
        S.scrollTo = i.date + '|' + i.start;
      } else {
        toast(DENIED[r && r.Result] || 'Bokningen gick inte igenom.', 5000);
      }
    } catch (e) {
      toast('Bokningen gick inte igenom: ' + e.message, 5000);
    } finally {
      hideSiteOverlay();
      delete S.sched[i.unitId]; // antal kvarvarande bokningar kan ha ändrats
      await Promise.all([loadView(), loadMine()]);
      busy(false);
    }
  }

  async function cancel(i) {
    if (!i.booking) return;
    busy('Avbokar…');
    try {
      const r = await api('remove_booking', { ObjectId: i.unitId, BookingId: i.booking.Id, Date: i.date });
      if (r && r.Bookings) S.resv[i.unitId] = { Bookings: r.Bookings, GreyList: r.GreyList || [] };
      if (!r || r.Result === undefined || r.Result === 0) toast(`✓ Avbokat: ${i.res}, ${dayShort(i.date)} ${i.start}–${i.end}`);
      else toast(DENIED[r.Result] || 'Avbokningen gick inte igenom.', 5000);
    } catch (e) {
      toast('Avbokningen gick inte igenom: ' + e.message, 5000);
    } finally {
      hideSiteOverlay();
      delete S.sched[i.unitId];
      await Promise.all([loadView(), loadMine()]);
      busy(false);
    }
  }

  /* ================= Start ================= */

  function ensureViewport() {
    let vp = document.querySelector('meta[name=viewport]');
    if (!vp) { vp = document.createElement('meta'); vp.name = 'viewport'; document.head.appendChild(vp); }
    vp.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
  }

  function ready() {
    try {
      const vm = window.bookingViewModel;
      return vm && window.Ajax && window.apiUrl && vm.availableLaundryUnits && vm.availableLaundryUnits().length > 0;
    } catch (e) { return false; }
  }

  function start() {
    const vm = window.bookingViewModel;
    S.units = vm.availableLaundryUnits().map(u => ({ Id: window.ko ? window.ko.unwrap(u.Id) : u.Id, Name: window.ko ? window.ko.unwrap(u.Name) : u.Name }));
    buildUI();
    if (!sess.get('orig')) document.documentElement.classList.add('tb-on');
    renderChips();
    renderList();
    const on = root.querySelector('.tb-chip.on');
    if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    refreshAll(false);
    // Uppdatera när du kommer tillbaka till fliken
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - (S.lastRefresh || 0) > 30e3) refreshAll(false);
    });
    // Rulla om dagarna vid midnatt / ta bort passerade pass
    setInterval(() => { if (!$('#tb-sheet').classList.contains('open')) renderList(); }, 60e3);
  }

  ensureViewport();
  // Vänta tills sidans egen app har laddat (efter inloggning)
  const poll = setInterval(() => { if (ready()) { clearInterval(poll); start(); } }, 300);
})();
