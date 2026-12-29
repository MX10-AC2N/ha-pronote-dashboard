/* Pronote Dashboard Strategy — porté depuis dashboard_generator.py
 * Génère un dashboard multi-enfants à la volée depuis les attributs de
 * sensor.pronote_dashboard_configuration.
 *
 * Technique : String.raw + fix() pour préserver les ` et ${} destinés
 * à l'évaluation runtime de button-card.
 */

const raw = String.raw;
const fix = (s) =>
  s.replace(/\\`/g, "`").replace(/\\\$\{/g, "${");

class PronoteDashboardStrategy extends HTMLElement {
  static async generate(config, hass) {
    const DEFAULT_CFG = "sensor.pronote_dashboard_configuration";
    const DEFAULT_SEL = "select.pronote_dashboard_enfant";
    const configEntries = Object.entries(hass.states);
    const configCandidates = configEntries.filter(
      ([entityId, state]) =>
        entityId.startsWith("sensor.") &&
        Array.isArray(state.attributes?.children) &&
        (state.attributes?.config_entity_id === entityId ||
          /_configuration(?:_\d+)?$/.test(entityId)),
    );
    const cfgEntry =
      configCandidates.find(
        ([entityId, state]) =>
          state.attributes.config_entity_id === entityId &&
          state.attributes.children.length > 0,
      ) ||
      configCandidates.find(
        ([, state]) => state.attributes.children.length > 0,
      ) ||
      configEntries.find(([entityId]) => entityId === DEFAULT_CFG) ||
      configCandidates[0];
    const configEntityId = cfgEntry?.[0] || DEFAULT_CFG;
    const cfgState = cfgEntry?.[1];
    const selectEntityId = cfgState?.attributes?.select_entity_id || DEFAULT_SEL;
    const CFG = configEntityId;
    const SEL = selectEntityId;
    const children = (cfgState && cfgState.attributes && cfgState.attributes.children) || [];

    // ── État vide ─────────────────────────────────────────────
    if (children.length === 0) {
      return {
        views: [{
          title: "Pronote",
          path: "pronote",
          icon: "mdi:school",
          cards: [{
            type: "markdown",
            content:
              cfgState
                ? "## Aucun enfant détecté\n\n" +
                  "Le capteur de configuration Pronote Dashboard ne publie aucun enfant. " +
                  "Vérifiez sa configuration, puis rechargez le dashboard."
                : "## Configuration Pronote indisponible\n\n" +
                  "Le capteur de configuration Pronote Dashboard n’a pas encore été chargé. " +
                  "Vérifiez l’intégration et rechargez le dashboard.",
          }],
        }],
      };
    }

    // ── Triggers update ───────────────────────────────────────
    const sensorSuffixes = [
      "today_s_timetable", "tomorrow_s_timetable", "next_day_s_timetable", "period_s_timetable",
      "grades", "averages", "overall_average",
      "overall_average_trimestre_1", "overall_average_trimestre_2",
      "overall_average_semestre_1",
      "grades_trimestre_1", "grades_trimestre_2", "grades_semestre_1",
      "averages_trimestre_1", "averages_trimestre_2", "averages_semestre_1",
      "evaluations", "absences", "delays", "menus",
      "information_and_surveys", "class", "current_period",
    ];
    const triggers = [selectEntityId, configEntityId];
    for (const c of children) {
      for (const suf of sensorSuffixes) triggers.push(`${c.prefix}${suf}`);
      for (const [entityId] of configEntries) {
        if (entityId.startsWith(c.prefix)) triggers.push(entityId);
      }
    }

    // ── Préambule JS commun à chaque carte ────────────────────
    const resolveJs = raw`
  const CFG = ${JSON.stringify(configEntityId)};
  const SEL = ${JSON.stringify(selectEntityId)};
  const cfg = states[CFG];
  const children = (cfg && cfg.attributes && cfg.attributes.children) || [];
  const sel = states[SEL];
  const selectedName = (sel && sel.state && sel.state !== 'unknown' && sel.state !== 'unavailable') ? sel.state : (children[0] && children[0].name);
  const child = children.find(c => c.name === selectedName) || children[0] || {};
  const p = child.prefix || 'sensor.pronote_';
  const prenom = child.name || 'Élève';
  const etablissement = child.school || '';
`;

    // ── CSS partagé ───────────────────────────────────────────
    const css = raw`<style>
  ha-icon { margin:0 !important; flex:none; }
  .t { display:flex; align-items:center; gap:11px; font-size:15px; font-weight:750; letter-spacing:-.02em; margin-bottom:16px; }
  .t .ic { width:38px; height:38px; border-radius:13px; display:flex; align-items:center; justify-content:center; color:#fff; }
  .t .ic ha-icon { --mdc-icon-size:20px; }
  .t .droite { margin-left:auto; font-size:12px; font-weight:500; opacity:.65; }
  .row { display:flex; align-items:center; gap:12px; padding:11px 13px; border-radius:16px; background:var(--secondary-background-color,rgba(127,127,127,.07)); border:1px solid var(--divider-color,rgba(127,127,127,.10)); margin-bottom:8px; }
  .grow { flex:1; min-width:0; }
  .mat { font-weight:600; overflow:hidden; text-overflow:ellipsis; }
  .sub { font-size:12px; line-height:1.45; color:var(--secondary-text-color); }
  .pill { font-size:10px; font-weight:750; padding:4px 9px; border-radius:999px; white-space:nowrap; letter-spacing:.02em; }
  .h { display:flex; flex-direction:column; align-items:center; min-width:46px; font-variant-numeric:tabular-nums; }
  .h span { font-size:11px; opacity:.6; }
  .annule .mat { text-decoration:line-through; opacity:.6; }
  .passe { opacity:.45; }
  .encours { box-shadow:0 0 0 2px #43a047 inset; }
  .badge { min-width:48px; height:48px; border-radius:14px; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:17px; line-height:1; }
  .badge small { font-size:10px; font-weight:600; opacity:.85; margin-top:3px; }
  .bar { position:relative; height:8px; border-radius:99px; background:rgba(127,127,127,.2); margin-top:6px; }
  .fill { position:absolute; left:0; top:0; bottom:0; border-radius:99px; }
  .mark { position:absolute; top:-3px; width:3px; height:14px; border-radius:2px; background:var(--primary-text-color); opacity:.7; }
  .jour { font-size:11px; font-weight:750; text-transform:uppercase; letter-spacing:.09em; color:var(--secondary-text-color); margin:16px 0 8px; }
  .jour:first-of-type { margin-top:0; }
  .vide { text-align:center; padding:18px; opacity:.6; }
  .alerte { padding:8px 12px; border-radius:12px; background:rgba(229,57,53,.15); color:#e53935; font-weight:600; margin-bottom:10px; }
  .stats { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px; }
  .stat { text-align:center; padding:12px 6px; border-radius:16px; background:var(--secondary-background-color,rgba(127,127,127,.07)); border:1px solid var(--divider-color,rgba(127,127,127,.10)); }
  .stat b { display:block; font-size:22px; letter-spacing:-.04em; }
  .stat span { font-size:10px; color:var(--secondary-text-color); }
  .dot { width:10px; height:10px; border-radius:50%; flex:none; }
  .acq { display:inline-block; font-size:10px; font-weight:800; padding:2px 6px; border-radius:6px; margin:3px 3px 0 0; color:#fff; }
  .menu { padding:12px 14px; border-radius:16px; background:var(--secondary-background-color,rgba(127,127,127,.07)); border:1px solid var(--divider-color,rgba(127,127,127,.10)); margin-bottom:8px; }
  .menu div { margin-top:3px; }
  input.sel { display:none; }
  .panel { display:none; }
  .nav { margin-left:auto; display:flex; align-items:center; gap:6px; }
  .nav label { width:36px; height:36px; touch-action:manipulation; -webkit-tap-highlight-color:transparent; border-radius:10px; display:flex; align-items:center; justify-content:center; cursor:pointer; background:rgba(127,127,127,.16); font-size:20px; font-weight:700; user-select:none; }
  .nav label:hover { background:rgba(127,127,127,.3); }
  .nav label.off { opacity:.25; cursor:default; }
  .pts { display:flex; gap:4px; }
  .pts span { width:6px; height:6px; border-radius:50%; background:rgba(127,127,127,.4); }
  .pts span.on { background:var(--primary-text-color); }
  .tabs { margin-left:auto; display:flex; gap:4px; }
  .tabs label { min-width:34px; height:30px; padding:0 8px; border-radius:9px; display:flex; align-items:center; justify-content:center; cursor:pointer; background:rgba(127,127,127,.16); font-size:12px; font-weight:700; user-select:none; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }
  .tabs label:hover { background:rgba(127,127,127,.3); }
  .tabs label.on { background:#0ea5e9; color:#fff; cursor:default; }
  .hero { position:relative; overflow:hidden; padding:26px; border-radius:26px; color:#fff; background:linear-gradient(118deg,#111827 0%,#172554 52%,#4338ca 100%); }
  .hero:after { content:""; position:absolute; width:340px; height:340px; right:-120px; top:-200px; border-radius:50%; background:radial-gradient(circle,rgba(129,140,248,.42),transparent 68%); pointer-events:none; }
  .hero-top { position:relative; z-index:1; display:flex; align-items:center; justify-content:space-between; gap:20px; margin-bottom:22px; }
  .hero-kicker { font-size:10px; font-weight:800; letter-spacing:.16em; text-transform:uppercase; opacity:.72; }
  .hero-name { margin-top:5px; font-size:clamp(25px,3vw,36px); font-weight:800; line-height:1.06; letter-spacing:-.045em; }
  .hero-meta { margin-top:8px; font-size:13px; opacity:.72; }
  .hero-score { position:relative; z-index:1; min-width:118px; text-align:center; }
  .hero-score strong { display:block; font-size:36px; line-height:1; letter-spacing:-.06em; }
  .hero-score span { display:block; margin-top:7px; font-size:10px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; opacity:.68; }
  .hero-metrics { position:relative; z-index:1; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:9px; }
  .hero-metric { min-width:0; padding:12px 13px; border:1px solid rgba(255,255,255,.13); border-radius:16px; background:rgba(255,255,255,.085); }
  .hero-label { font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; opacity:.66; }
  .hero-value { margin-top:5px; overflow:hidden; font-size:14px; font-weight:750; text-overflow:ellipsis; white-space:nowrap; }
  .hero-detail { overflow:hidden; margin-top:3px; font-size:11px; opacity:.66; text-overflow:ellipsis; white-space:nowrap; }
  @media (max-width:700px) {
    .hero { padding:20px; }
    .hero-top { align-items:flex-start; margin-bottom:18px; }
    .hero-score { min-width:84px; }
    .hero-score strong { font-size:30px; }
    .hero-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); }
  }
</style>`;

    // ── Template : Emploi du temps ────────────────────────────
    const edtHtml = fix(raw`[[[
${resolveJs}
  const lecons = e => (states[p + e] && states[p + e].attributes.lessons) || [];
  const cle = c => String(c.start_at).slice(0, 10);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const now = new Date();
  const ajK = iso(now);
  const dem = new Date(now); dem.setDate(dem.getDate() + 1);
  const demK = iso(dem);
  const parJour = {};
  for (const c of lecons('period_s_timetable')) (parJour[cle(c)] = parJour[cle(c)] || []).push(c);
  for (const e of ['today_s_timetable', 'tomorrow_s_timetable', 'next_day_s_timetable']) { const l = lecons(e); if (l.length) parJour[cle(l[0])] = l; }
  const dates = Object.keys(parJour).filter(k => k >= ajK).sort().slice(0, 7);
  const entete = (titre, sous, nav) => \`<div class="t"><div class="ic" style="background:#4f46e5"><ha-icon icon="mdi:calendar-clock"></ha-icon></div>
    <div style="line-height:1.15">\${titre}<div class="sub" style="font-weight:500">\${sous}</div></div>\${nav || ''}</div>\`;
  if (!dates.length) return variables.css + entete('Emploi du temps', '') + \`<div class="vide">Pas de cours à venir 🎉</div>\`;
  let def = 0;
  if (dates[0] === ajK && dates.length > 1) {
    const fin = Math.max(...parJour[ajK].map(c => new Date(c.end_at).getTime()));
    if (now.getTime() > fin) def = 1;
  }
  const fl = (id, txt) => \`<label for="\${id}" onclick="this.getRootNode().getElementById('\${id}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">\${txt}</label>\`;
  let css = '<style>', radios = '', panels = '';
  dates.forEach((k, i) => {
    let cours = parJour[k].slice().sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
    cours = cours.filter(c => {
      if (!c.canceled) return true;
      return !cours.some(r => !r.canceled && r.lesson === c.lesson && r.start_at === c.start_at && r.end_at === c.end_at);
    });
    const [y, m, d] = k.split('-');
    const date = new Date(+y, m - 1, +d);
    const titre = k === ajK ? "Aujourd'hui" : k === demK ? 'Demain' : date.toLocaleDateString('fr-FR', { weekday: 'long' }).replace(/^./, s => s.toUpperCase());
    const sous = date.toLocaleDateString('fr-FR', [ajK, demK].includes(k) ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' });
    radios += \`<input type="radio" class="sel" name="edt" id="edt\${i}" \${i === def ? 'checked' : ''}>\`;
    css += \`#edt\${i}:checked ~ .p\${i} { display:block; } \`;
    const nav = \`<div class="nav">\${i > 0 ? fl('edt' + (i - 1), '‹') : '<label class="off">‹</label>'}
      <div class="pts">\${dates.map((_, j) => \`<span class="\${j === i ? 'on' : ''}"></span>\`).join('')}</div>
      \${i < dates.length - 1 ? fl('edt' + (i + 1), '›') : '<label class="off">›</label>'}</div>\`;
    let corps = '';
    const annules = cours.filter(c => c.canceled).length;
    if (annules) corps += \`<div class="alerte">⚠️ \${annules} cours annulé\${annules > 1 ? 's' : ''}</div>\`;
    for (const c of cours) {
      const deb = new Date(c.start_at), fin = new Date(c.end_at);
      const encours = now >= deb && now < fin;
      const passe = now >= fin;
      const coul = c.canceled ? '#e53935' : '#fb8c00';
      const statut = c.status ? \`<span class="pill" style="background:\${coul}26;color:\${coul}">\${c.status}</span>\` : '';
      const live = encours ? \`<span class="pill" style="background:#43a04726;color:#43a047">en cours</span>\` : '';
      corps += \`<div class="row \${c.canceled ? 'annule' : ''} \${passe ? 'passe' : ''} \${encours ? 'encours' : ''}" style="border-left:5px solid \${c.background_color || '#888'}">
        <div class="h"><b>\${c.start_time}</b><span>\${c.end_time}</span></div>
        <div class="grow"><div class="mat">\${c.lesson}\${c.test ? ' 📝' : ''}</div>
        <div class="sub">\${c.teacher_name || ''}\${c.classroom ? ' · ' + c.classroom : ''}</div></div>\${live}\${statut}</div>\`;
    }
    panels += \`<div class="panel p\${i}">\${entete(titre, sous, nav)}\${corps}</div>\`;
  });
  return variables.css + css + '</style>' + radios + panels;
]]]`);

    // ── Template : Cantine ────────────────────────────────────
    const cantineHtml = fix(raw`[[[
${resolveJs}
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const now = new Date(), ajK = iso(now);
  const dem = new Date(now); dem.setDate(dem.getDate() + 1);
  const demK = iso(dem);
  const menus = (((states[p + 'menus'] || {}).attributes || {}).menus || [])
    .filter(m => (m.is_lunch || m.is_dinner) && m.date >= ajK)
    .sort((a, b) => a.date.localeCompare(b.date) || a.is_dinner - b.is_dinner);
  const formatItems = items => (Array.isArray(items) ? items : [items])
    .map(item => {
      if (typeof item === 'string' || typeof item === 'number') return String(item);
      if (!item || typeof item !== 'object') return '';
      const name = typeof item.name === 'string' ? item.name : '';
      const labels = Array.isArray(item.labels)
        ? item.labels.map(label => typeof label === 'string' ? label : label && label.name).filter(Boolean).join(' · ')
        : '';
      return name && labels ? \`\${name} (\${labels})\` : name || labels;
    })
    .filter(Boolean)
    .join(', ');
  const entete = (titre, sous, nav) => \`<div class="t"><div class="ic" style="background:#ea580c"><ha-icon icon="mdi:silverware-fork-knife"></ha-icon></div>
    <div style="line-height:1.15">\${titre}<div class="sub" style="font-weight:500">\${sous}</div></div>\${nav || ''}</div>\`;
  if (!menus.length) return variables.css + entete('Cantine', '') + \`<div class="vide">Pas de menu publié</div>\`;
  const plats = [['first_meal', '🥗', 'Entrée'], ['main_meal', '🍗', 'Plat'], ['side_meal', '🥔', 'Accompagnement'], ['cheese', '🧀', 'Fromage'], ['dessert', '🍰', 'Dessert'], ['other_meal', '➕', 'Autre']];
  const fl = (id, txt) => \`<label for="\${id}" onclick="this.getRootNode().getElementById('\${id}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">\${txt}</label>\`;
  let css = '<style>', radios = '', panels = '';
  menus.forEach((m, i) => {
    const [y, mo, d] = m.date.split('-');
    const date = new Date(+y, mo - 1, +d);
    const repas = m.is_dinner ? 'Dîner' : 'Cantine';
    const titre = repas + ' ' + (m.date === ajK ? "aujourd'hui" : m.date === demK ? 'demain' : date.toLocaleDateString('fr-FR', { weekday: 'long' }));
    const sous = date.toLocaleDateString('fr-FR', [ajK, demK].includes(m.date) ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' });
    radios += \`<input type="radio" class="sel" name="menu" id="menu\${i}" \${i === 0 ? 'checked' : ''}>\`;
    css += \`#menu\${i}:checked ~ .mp\${i} { display:block; } \`;
    const nav = \`<div class="nav">\${i > 0 ? fl('menu' + (i - 1), '‹') : '<label class="off">‹</label>'}
      <div class="pts">\${menus.map((_, j) => \`<span class="\${j === i ? 'on' : ''}"></span>\`).join('')}</div>
      \${i < menus.length - 1 ? fl('menu' + (i + 1), '›') : '<label class="off">›</label>'}</div>\`;
    let corps = '';
    for (const [key, emoji, label] of plats) {
      const items = m[key];
      if (!items || !items.length) continue;
      const txt = formatItems(items);
      if (!txt.trim()) continue;
      corps += \`<div class="menu"><b>\${emoji} \${label}</b><div class="sub">\${txt}</div></div>\`;
    }
    panels += \`<div class="panel mp\${i}">\${entete(titre, sous, nav)}\${corps || '<div class="vide">Menu non détaillé</div>'}</div>\`;
  });
  return variables.css + css + '</style>' + radios + panels;
]]]`);

    // ── Template : Évaluations ────────────────────────────────
    const evalHtml = fix(raw`[[[
${resolveJs}
  const s = states[p + 'evaluations'];
  const evals = ((s && s.attributes.evaluations) || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8);
  const color = { 'A+': '#16a34a', 'A': '#22c55e', 'B': '#eab308', 'C': '#f97316', 'D': '#ef4444' };
  let out = variables.css + \`<div class="t"><div class="ic" style="background:#7c3aed"><ha-icon icon="mdi:checkbox-marked-circle-outline"></ha-icon></div>Évaluations</div>\`;
  if (!evals.length) return out + \`<div class="vide">Aucune évaluation</div>\`;
  for (const e of evals) {
    const acqs = (e.acquisitions || []).map(a => \`<span class="acq" style="background:\${color[a.level] || '#888'}">\${a.level || '?'}</span>\`).join('');
    out += \`<div class="row" style="align-items:flex-start"><div class="grow"><div class="mat">\${e.subject || e.name || ''}</div>
      <div class="sub">\${e.date ? String(e.date).slice(0, 10).split('-').reverse().join('/') : ''}\${e.name && e.subject ? ' · ' + e.name : ''}</div>
      <div style="margin-top:4px">\${acqs}</div></div></div>\`;
  }
  return out;
]]]`);

    // ── Template : Notes ──────────────────────────────────────
    const notesHtml = fix(raw`[[[
${resolveJs}
  const P = p;
  const per = Object.keys(states).filter(k => k.startsWith(P + 'grades_')).sort()
    .map(k => ({ e: k, nom: k.slice(P.length + 7) }));
  per.push({ e: P + 'grades', nom: (states[P + 'current_period'] || {}).state || '' });
  const court = n => { const m = String(n).match(/^([ts])[a-zé]*[ _](\d+)/i); return m ? m[1].toUpperCase() + m[2] : 'Actuel'; };
  const fl = (id, txt) => \`<label for="\${id}" onclick="this.getRootNode().getElementById('\${id}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">\${txt}</label>\`;
  const onglets = i => per.length < 2 ? '' : \`<div class="tabs">\${per.map((pp, j) => j === i ? \`<label class="on">\${court(pp.nom)}</label>\` : fl('pnote' + j, court(pp.nom))).join('')}</div>\`;
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  const mat = t => { const x = String(t).split(' > '); return x.length === 2 && x[0] === x[1] ? x[0] : String(t); };
  let css = '<style>', radios = '', panels = '';
  per.forEach((pp, i) => {
    const notes = (((states[pp.e] || {}).attributes || {}).grades || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    radios += \`<input type="radio" class="sel" name="notes" id="pnote\${i}" \${i === per.length - 1 ? 'checked' : ''}>\`;
    css += \`#pnote\${i}:checked ~ .n\${i} { display:block; } \`;
    let corps = '';
    if (!notes.length) corps = \`<div class="vide">Aucune note</div>\`;
    else {
      notes.forEach((g, idx) => {
        if (idx === 8) corps += \`<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:600;opacity:.7">Voir les \${notes.length - 8} autres notes</summary>\`;
        const val = num(g.grade), sur = num(g.out_of) || 20;
        const pct = val !== null ? val * 20 / sur : null;
        const coul = pct === null ? '#888' : pct >= 10 ? '#16a34a' : pct >= 8 ? '#eab308' : '#dc2626';
        const noteTxt = g.grade_out_of || (val !== null ? (String(g.grade) + '/' + (g.out_of || 20)) : '–');
        corps += \`<div class="row"><div class="badge" style="background:\${coul}">\${noteTxt}<small>/20</small></div>
          <div class="grow"><div class="mat">\${mat(g.subject || '')}</div>
          <div class="sub">\${g.date ? String(g.date).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : ''}\${g.coefficient ? ' · coef ' + g.coefficient : ''}\${g.class_average ? ' · cl. ' + g.class_average : ''}</div>
          \${g.comment ? \`<div class="sub" style="margin-top:2px">\${g.comment}</div>\` : ''}</div></div>\`;
        if (idx === notes.length - 1 && notes.length > 8) corps += \`</details>\`;
      });
    }
    panels += \`<div class="panel n\${i}"><div class="t"><div class="ic" style="background:#e11d48"><ha-icon icon="mdi:school"></ha-icon></div>Dernières notes\${onglets(i)}</div>\${corps}</div>\`;
  });
  return variables.css + css + '</style>' + radios + panels;
]]]`);

    // ── Template : Moyennes ───────────────────────────────────
    const moyHtml = fix(raw`[[[
${resolveJs}
  const P = p;
  const per = Object.keys(states).filter(k => k.startsWith(P + 'averages_')).sort()
    .map(k => ({ e: k, nom: k.slice(P.length + 9) }));
  per.push({ e: P + 'averages', nom: (states[P + 'current_period'] || {}).state || '' });
  const court = n => { const m = String(n).match(/^([ts])[a-zé]*[ _](\d+)/i); return m ? m[1].toUpperCase() + m[2] : 'Actuel'; };
  const fl = (id, txt) => \`<label for="\${id}" onclick="this.getRootNode().getElementById('\${id}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">\${txt}</label>\`;
  const onglets = i => per.length < 2 ? '' : \`<div class="tabs">\${per.map((pp, j) => j === i ? \`<label class="on">\${court(pp.nom)}</label>\` : fl('pmoy' + j, court(pp.nom))).join('')}</div>\`;
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  const mat = t => { const x = String(t).split(' > '); return x.length === 2 && x[0] === x[1] ? x[0] : String(t); };
  let css = '<style>', radios = '', panels = '';
  per.forEach((pp, i) => {
    const avgs = (((states[pp.e] || {}).attributes || {}).averages || []);
    radios += \`<input type="radio" class="sel" name="moy" id="pmoy\${i}" \${i === per.length - 1 ? 'checked' : ''}>\`;
    css += \`#pmoy\${i}:checked ~ .m\${i} { display:block; } \`;
    let corps = '';
    if (!avgs.length) corps = \`<div class="vide">Pas de moyenne</div>\`;
    else for (const a of avgs) {
      const val = num(a.average), sur = num(a.out_of) || 20, cl = num(a.class_average ?? a.class);
      if (val === null) continue;
      const pct = Math.min(100, val * 100 / sur);
      const clpct = cl !== null ? Math.min(100, cl * 100 / sur) : null;
      const coul = cl !== null ? (val >= cl ? '#16a34a' : '#f97316') : '#0ea5e9';
      corps += \`<div style="margin-bottom:10px"><div class="mat">\${mat(a.subject || '')}</div>
        <div class="sub">\${String(a.average).replace('.', ',')}\${sur !== 20 ? '/' + sur : ''}\${cl !== null ? ' · classe ' + String(cl).replace('.', ',') : ''}</div>
        <div class="bar"><div class="fill" style="width:\${pct}%;background:\${coul}"></div>
        \${clpct !== null ? \`<div class="mark" style="left:\${clpct}%"></div>\` : ''}</div></div>\`;
    }
    panels += \`<div class="panel m\${i}"><div class="t"><div class="ic" style="background:#0891b2"><ha-icon icon="mdi:chart-bar"></ha-icon></div>Moyennes\${onglets(i)}</div>\${corps}</div>\`;
  });
  return variables.css + css + '</style>' + radios + panels;
]]]`);

    // ── Template : Devoirs ────────────────────────────────────
    const devoirsHtml = fix(raw`[[[
${resolveJs}
  const list = ((states[p + 'homework'] || {}).attributes || {}).homework
    || ((states[p + 'period_s_homework'] || {}).attributes || {}).homework
    || [];
  const iso = d => { try { return String(d).slice(0, 10); } catch(e) { return ''; } };
  const now = new Date();
  const ajK = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  const items = list.slice().sort((a, b) => iso(a.date || a.for_date || a.done_date).localeCompare(iso(b.date || b.for_date || b.done_date)));
  const todo = items.filter(h => !h.done && !h.finished);
  const done = items.filter(h => h.done || h.finished);
  let out = variables.css + \`<div class="t"><div class="ic" style="background:#db2777"><ha-icon icon="mdi:notebook-edit-outline"></ha-icon></div>Devoirs<span class="droite">\${todo.length} à faire</span></div>\`;
  if (!items.length) return out + \`<div class="vide">Aucun devoir</div>\`;
  const render = (h) => {
    const date = iso(h.date || h.for_date || '');
    const [y, m, d] = date.split('-');
    const late = date && date < ajK && !h.done && !h.finished;
    const matiere = h.subject || h.lesson || h.title || 'Devoir';
    const desc = String(h.description || h.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const court = desc.length > 120 ? desc.slice(0, 120) + '…' : desc;
    const coul = (h.done || h.finished) ? '#16a34a' : (late ? '#dc2626' : '#db2777');
    return \`<div class="row" style="align-items:flex-start"><div class="grow">
      <div class="mat">\${matiere}\${h.to_do_for || h.for ? '' : ''}</div>
      <div class="sub">\${d && m ? d + '/' + m : ''}\${late ? ' · en retard' : ''}\${h.done || h.finished ? ' · fait' : ''}</div>
      \${court ? \`<div class="sub" style="margin-top:3px">\${court}</div>\` : ''}
    </div><span class="pill" style="background:\${coul}26;color:\${coul}">\${h.done || h.finished ? 'fait' : (late ? 'retard' : 'à faire')}</span></div>\`;
  };
  for (const h of todo.slice(0, 8)) out += render(h);
  if (todo.length > 8) out += \`<div class="sub" style="text-align:center;margin-top:6px">+ \${todo.length - 8} autre(s)</div>\`;
  if (!todo.length && done.length) {
    out += \`<div class="vide">Tout est fait 🎉</div>\`;
    for (const h of done.slice(0, 3)) out += render(h);
  }
  return out;
]]]`);

    // ── Template : Informations ───────────────────────────────
    const infosHtml = fix(raw`[[[
${resolveJs}
  const s = states[p + 'information_and_surveys'];
  const infos = ((s && s.attributes.information_and_surveys) || []).slice()
    .sort((a, b) => String(b.creation_date || b.start_date).localeCompare(String(a.creation_date || a.start_date)));
  const nonLues = infos.filter(i => !i.read).length;
  let out = variables.css + \`<div class="t"><div class="ic" style="background:#2563eb"><ha-icon icon="mdi:email-newsletter"></ha-icon></div>Informations<span class="droite">\${nonLues} non lue\${nonLues > 1 ? 's' : ''}</span></div>\`;
  if (!infos.length) return out + \`<div class="vide">Aucune information</div>\`;
  for (const i of infos.slice(0, 5)) {
    const [y, m, d] = String(i.creation_date || i.start_date || '').slice(0, 10).split('-');
    const txt = String(i.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const court = txt.length > 140 ? txt.slice(0, 140) + '…' : txt;
    out += \`<div class="row" style="align-items:flex-start">
      <span class="dot" style="margin-top:5px;background:\${i.read ? 'rgba(127,127,127,.4)' : '#2563eb'}"></span>
      <div class="grow"><div class="mat" style="\${i.read ? 'font-weight:500' : ''}">\${i.title || 'Sans titre'}\${i.survey ? ' 🗳️' : ''}</div>
      <div class="sub">\${i.author || ''}\${d ? ' · ' + d + '/' + m : ''}</div>
      \${court ? \`<div class="sub" style="margin-top:3px">\${court}</div>\` : ''}</div></div>\`;
  }
  return out;
]]]`);

    // ── Template : Agenda unifié ──────────────────────────────
    const agendaHtml = fix(raw`[[[
${resolveJs}
  const dateKey = value => String(value || '').slice(0, 10);
  const today = new Date();
  const todayKey = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  const dayOffset = key => {
    const [year, month, day] = key.split('-').map(Number);
    const [todayYear, todayMonth, todayDay] = todayKey.split('-').map(Number);
    return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(todayYear, todayMonth - 1, todayDay)) / 86400000);
  };
  const labelDate = key => {
    const offset = dayOffset(key);
    if (offset === 0) return "Aujourd'hui";
    if (offset === 1) return 'Demain';
    const [y, m, d] = key.split('-');
    return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const events = [];
  const seen = new Set();
  const nowTime = today.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  for (const suffix of ['today_s_timetable', 'tomorrow_s_timetable', 'next_day_s_timetable', 'period_s_timetable']) {
    const lessons = (((states[p + suffix] || {}).attributes || {}).lessons || []);
    for (const lesson of lessons) {
      const key = dateKey(lesson.start_at);
      if (!key || dayOffset(key) < 0 || dayOffset(key) > 7) continue;
      if (key === todayKey && (lesson.start_time || '') < nowTime) continue;
      const id = 'lesson|' + key + '|' + (lesson.start_time || '') + '|' + (lesson.lesson || '');
      if (seen.has(id)) continue;
      seen.add(id);
      events.push({
        date: key,
        time: lesson.start_time || '',
        kind: 'Cours',
        title: lesson.lesson || 'Cours',
        detail: [lesson.teacher_name, lesson.classroom ? 'Salle ' + lesson.classroom : ''].filter(Boolean).join(' · '),
        canceled: !!lesson.canceled,
      });
    }
  }
  const homework = [
    ...((((states[p + 'homework'] || {}).attributes || {}).homework) || []),
    ...((((states[p + 'period_s_homework'] || {}).attributes || {}).homework) || []),
  ];
  for (const item of homework) {
    if (item.done || item.finished) continue;
    const date = dateKey(item.date);
    if (!date || dayOffset(date) > 7) continue;
    const title = item.subject || 'Devoir';
    const detail = item.short_description || item.description || '';
    const id = 'homework|' + date + '|' + title + '|' + detail;
    if (seen.has(id)) continue;
    seen.add(id);
    events.push({ date, time: '', kind: 'Devoir', title, detail, overdue: dayOffset(date) < 0 });
  }
  const evaluations = (((states[p + 'evaluations'] || {}).attributes || {}).evaluations || []);
  for (const item of evaluations) {
    const date = dateKey(item.date);
    if (!date || dayOffset(date) < 0 || dayOffset(date) > 7) continue;
    const title = item.subject || item.name || 'Évaluation';
    const detail = item.name && item.subject ? item.name : item.description || '';
    events.push({ date, time: '', kind: 'Évaluation', title, detail });
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.kind.localeCompare(b.kind));
  let out = variables.css + '<div class="t"><div class="ic" style="background:#4f46e5"><ha-icon icon="mdi:calendar-clock"></ha-icon></div>Agenda de la semaine<span class="droite">cours · devoirs · évaluations</span></div>';
  if (!events.length) return out + '<div class="vide">Aucun cours, devoir ou contrôle à venir</div>';
  let currentDate = '';
  for (const event of events.slice(0, 16)) {
    if (event.date !== currentDate) {
      currentDate = event.date;
      out += '<div class="jour">' + esc(labelDate(event.date)) + '</div>';
    }
    const color = event.canceled ? '#dc2626' : event.overdue ? '#ea580c' : event.kind === 'Devoir' ? '#db2777' : event.kind === 'Évaluation' ? '#7c3aed' : '#0ea5e9';
    const icon = event.kind === 'Cours' ? 'mdi:book-open-variant' : event.kind === 'Devoir' ? 'mdi:notebook-edit-outline' : 'mdi:clipboard-check-outline';
    out += '<div class="row' + (event.canceled ? ' annule' : '') + '"><div class="h"><ha-icon icon="' + icon + '" style="color:' + color + ';--mdc-icon-size:20px"></ha-icon><span>' + esc(event.time || event.kind) + '</span></div><div class="grow"><div class="mat">' + esc(event.title) + '</div><div class="sub">' + esc(event.detail) + (event.canceled ? ' · cours annulé' : event.overdue ? ' · en retard' : '') + '</div></div><span class="pill" style="background:' + color + '26;color:' + color + '">' + esc(event.kind) + '</span></div>';
  }
  if (events.length > 16) out += '<div class="sub" style="text-align:center">+' + (events.length - 16) + ' autre(s) événement(s)</div>';
  return out;
]]]`);

    // ── Template : Synthèse du jour ──────────────────────────
    const summaryHtml = fix(raw`[[[
${resolveJs}
  const today = new Date();
  const todayKey = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  const lessons = (((states[p + 'today_s_timetable'] || {}).attributes || {}).lessons || []);
  const homeworkSeen = new Set();
  const homework = [
    ...((((states[p + 'homework'] || {}).attributes || {}).homework) || []),
    ...((((states[p + 'period_s_homework'] || {}).attributes || {}).homework) || []),
  ].filter(h => {
    const key = [h.date, h.subject, h.short_description || h.description].join('|');
    if (homeworkSeen.has(key)) return false;
    homeworkSeen.add(key);
    return true;
  });
  const dueToday = homework.filter(h => !h.done && !h.finished && String(h.date || '').slice(0, 10) === todayKey).length;
  const overdue = homework.filter(h => {
    const date = String(h.date || '').slice(0, 10);
    return !h.done && !h.finished && date && date < todayKey;
  }).length;
  const evals = ((((states[p + 'evaluations'] || {}).attributes || {}).evaluations) || []).filter(e => String(e.date || '').slice(0, 10) === todayKey);
  const canceled = lessons.filter(l => l.canceled).length;
  const upcoming = lessons.filter(l => !l.canceled && (l.start_time || '') >= today.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })).sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
  const next = upcoming.length;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const alerts = [];
  if (overdue) alerts.push('<div class="alerte">⚠️ ' + overdue + ' devoir' + (overdue > 1 ? 's' : '') + ' en retard</div>');
  if (canceled) alerts.push('<div class="alerte" style="background:rgba(234,179,8,.15);color:#a16207">Cours annulé aujourd’hui : ' + canceled + '</div>');
  let out = variables.css + '<div class="t"><div class="ic" style="background:#ea580c"><ha-icon icon="mdi:weather-sunny"></ha-icon></div>À retenir aujourd’hui</div>';
  out += alerts.join('');
  out += '<div class="stats"><div class="stat"><b>' + next + '</b><span>cours restants</span></div><div class="stat"><b>' + dueToday + '</b><span>devoir' + (dueToday === 1 ? '' : 's') + ' à rendre</span></div><div class="stat"><b>' + evals.length + '</b><span>évaluation' + (evals.length === 1 ? '' : 's') + '</span></div></div>';
  if (upcoming.length) out += '<div class="row"><ha-icon icon="mdi:book-open-variant" style="color:#0ea5e9"></ha-icon><div class="grow"><div class="mat">Prochain cours : ' + esc(upcoming[0].lesson) + '</div><div class="sub">À ' + esc(upcoming[0].start_time) + (upcoming[0].classroom ? ' · salle ' + esc(upcoming[0].classroom) : '') + '</div></div></div>';
  else out += '<div class="sub" style="text-align:center">Aucun autre cours prévu aujourd’hui</div>';
  if (!alerts.length) out += '<div class="sub" style="text-align:center">Pas d’urgence signalée pour aujourd’hui 👍</div>';
  return out;
]]]`);

    // ── Template : Évolution des moyennes ────────────────────
    const evolutionHtml = fix(raw`[[[
${resolveJs}
  const num = value => { const n = parseFloat(String(value == null ? '' : value).replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const keys = Object.keys(states).filter(k => k.startsWith(p + 'averages_')).sort();
  const periods = (((states[p + 'previous_periods'] || {}).attributes || {}).periods || [])
    .filter(period => period.id && states[p + 'averages_' + period.id])
    .sort((a, b) => new Date(a.end || a.start || 0) - new Date(b.end || b.start || 0));
  const previousKey = periods.length ? p + 'averages_' + periods[periods.length - 1].id : keys[keys.length - 1];
  const previous = previousKey ? (((states[previousKey] || {}).attributes || {}).averages || []) : [];
  const current = (((states[p + 'averages'] || {}).attributes || {}).averages || []);
  const normalized = value => String(value || '').trim().toLocaleLowerCase('fr-FR');
  const previousBySubject = new Map(previous.map(a => [normalized(a.subject), a]));
  const display = current.map(a => {
    const old = previousBySubject.get(normalized(a.subject));
    const value = num(a.average), oldValue = old ? num(old.average) : null;
    return { subject: a.subject || 'Matière', value, oldValue, delta: value !== null && oldValue !== null ? value - oldValue : null, classAverage: num(a.class_average ?? a.class) };
  }).filter(a => a.value !== null).sort((a, b) => a.subject.localeCompare(b.subject, 'fr'));
  const previousName = periods.length ? periods[periods.length - 1].name : previousKey ? previousKey.slice(p.length + 9).replace(/_/g, ' ') : 'période actuelle';
  let out = variables.css + '<div class="t"><div class="ic" style="background:#0891b2"><ha-icon icon="mdi:chart-timeline-variant"></ha-icon></div>Progression par matière<span class="droite">' + previousName + '</span></div>';
  if (!display.length) return out + '<div class="vide">Aucune moyenne disponible</div>';
  for (const item of display) {
    const delta = item.delta;
    const trend = delta === null ? '—' : (delta > 0.005 ? '↗ +' : delta < -0.005 ? '↘ ' : '→ ') + Math.abs(delta).toFixed(2).replace('.', ',');
    const color = delta === null ? '#64748b' : delta >= 0 ? '#16a34a' : '#dc2626';
    const classLabel = item.classAverage === null ? '' : ' · classe ' + item.classAverage.toFixed(2).replace('.', ',');
    out += '<div class="row"><div class="grow"><div class="mat">' + String(item.subject).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) + '</div><div class="sub">' + item.value.toFixed(2).replace('.', ',') + '/20' + classLabel + '</div></div><span class="pill" style="background:' + color + '26;color:' + color + '">' + trend + '</span></div>';
  }
  if (!keys.length) out += '<div class="sub" style="text-align:center">La comparaison apparaîtra quand une période précédente sera disponible.</div>';
  return out;
]]]`);

    // ── Template : État des données ──────────────────────────
    const statusHtml = fix(raw`[[[
${resolveJs}
  const timetable = states[p + 'today_s_timetable'];
  const updatedAt = timetable && timetable.attributes ? timetable.attributes.updated_at : null;
  const server = states[p + 'server_status'];
  const serverState = server ? server.state : 'unknown';
  const statusLabels = { operational: 'Serveur Pronote accessible', maintenance: 'Maintenance Pronote', error: 'Erreur du serveur Pronote', unreachable: 'Serveur Pronote injoignable' };
  const statusColors = { operational: '#16a34a', maintenance: '#d97706', error: '#dc2626', unreachable: '#dc2626' };
  const formatTime = value => {
    if (!value) return 'Indisponible';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Indisponible';
    return date.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };
  let freshness = 'Indisponible';
  if (updatedAt) {
    const date = new Date(updatedAt);
    if (!Number.isNaN(date.getTime())) {
      const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
      freshness = minutes < 1 ? 'à l’instant' : minutes < 60 ? 'il y a ' + minutes + ' min' : 'il y a ' + Math.floor(minutes / 60) + ' h';
    }
  }
  const serverColor = statusColors[serverState] || '#64748b';
  const lastChecked = server && server.attributes ? server.attributes.last_checked : null;
  return variables.css + '<div class="t"><div class="ic" style="background:#475569"><ha-icon icon="mdi:cloud-sync-outline"></ha-icon></div>Connexion et actualisation</div><div class="row"><span class="dot" style="background:' + serverColor + '"></span><div class="grow"><div class="mat">' + (statusLabels[serverState] || 'État du serveur inconnu') + '</div><div class="sub">Vérifié : ' + formatTime(lastChecked) + '</div></div></div><div class="row"><ha-icon icon="mdi:database-clock-outline" style="color:#0ea5e9"></ha-icon><div class="grow"><div class="mat">Dernière synchronisation des données</div><div class="sub">' + freshness + (updatedAt ? ' · ' + formatTime(updatedAt) : '') + '</div></div></div>';
]]]`);

    // ── Template : Vie scolaire ───────────────────────────────
    const vieHtml = fix(raw`[[[
${resolveJs}
  const records = (suffix, attribute, type) => Object.keys(states)
    .filter(key => key === p + suffix || key.startsWith(p + suffix + '_'))
    .flatMap(key => {
      const period = key === p + suffix ? 'Période actuelle' : key.slice((p + suffix + '_').length).replace(/_/g, ' ').replace(/(^| )\S/g, value => value.toUpperCase());
      return ((((states[key] || {}).attributes || {})[attribute]) || []).map(item => ({ ...item, type, period }));
    });
  const abs = records('absences', 'absences', 'Absence');
  const ret = records('delays', 'delays', 'Retard');
  const pun = records('punishments', 'punishments', 'Sanction');
  const nonJ = abs.filter(a => !a.justified).length + ret.filter(r => !r.justified).length;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dm = v => { const [y, m, d] = String(v).slice(0, 10).split('-'); return \`\${d}/\${m}\`; };
  let out = variables.css + \`<div class="t"><div class="ic" style="background:#0d9488"><ha-icon icon="mdi:clipboard-account"></ha-icon></div>Vie scolaire</div>
    <div class="stats">
      <div class="stat"><b>\${abs.length}</b><span>absence\${abs.length > 1 ? 's' : ''}</span></div>
      <div class="stat"><b>\${ret.length}</b><span>retard\${ret.length > 1 ? 's' : ''}</span></div>
      <div class="stat"><b style="color:\${nonJ ? '#dc2626' : '#16a34a'}">\${nonJ}</b><span>non justifié\${nonJ > 1 ? 's' : ''}</span></div>
    </div>\`;
  if (pun.length) {
    out += \`<div class="alerte" style="background:rgba(234,179,8,.15);color:#a16207">⚖️ \${pun.length} sanction\${pun.length > 1 ? 's' : ''} enregistrée\${pun.length > 1 ? 's' : ''}</div>\`;
  }
  const items = [
    ...abs.map(a => ({ date: String(a.from || ''), type: a.type, detail: [a.hours && a.hours + ' h', a.days && a.days + ' jour(s)', a.to && a.to !== a.from && 'jusqu’au ' + dm(a.to)].filter(Boolean).join(' · '), motif: a.reason, ok: a.justified, period: a.period, icone: 'mdi:account-off' })),
    ...ret.map(r => ({ date: String(r.date || ''), type: r.type, detail: r.minutes != null ? r.minutes + ' min' : '', motif: r.justification || r.reasons || r.reason, ok: r.justified, period: r.period, icone: 'mdi:clock-alert' })),
    ...pun.map(x => ({ date: String(x.date || x.start_date || ''), type: x.type, detail: [x.nature, x.duration, x.homework].filter(Boolean).join(' · '), motif: x.reasons || x.reason || x.circumstances, ok: true, period: x.period, icone: 'mdi:gavel' })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
  if (!items.length) return out + \`<div class="vide">Rien à signaler 👍</div>\`;
  for (const i of items) {
    const coul = i.type === 'Sanction' ? '#a16207' : (i.ok ? '#16a34a' : '#dc2626');
    const pill = i.type === 'Sanction' ? 'sanction' : (i.ok ? 'justifié' : 'non justifié');
    out += \`<div class="row"><ha-icon icon="\${i.icone}" style="--mdc-icon-size:20px;color:\${coul}"></ha-icon>
      <div class="grow"><div class="mat">\${esc(i.type)} · \${dm(i.date)}</div><div class="sub">\${esc(i.detail)}\${i.motif ? ' · ' + esc(i.motif) : ''}\${i.period !== 'Période actuelle' ? ' · ' + esc(i.period) : ''}</div></div>
      <span class="pill" style="background:\${coul}26;color:\${coul}">\${pill}</span></div>\`;
  }
  if (abs.length + ret.length + pun.length > 20) out += \`<div class="sub" style="text-align:center">20 événements affichés sur \${abs.length + ret.length + pun.length}</div>\`;
  return out;
]]]`);

    // ── Template : Hero (bandeau) ─────────────────────────────
    const heroHtml = fix(raw`[[[
${resolveJs}
  const st = e => states[p + e] ? states[p + e].state : null;
  const at = (e, a) => states[p + e] ? states[p + e].attributes[a] : null;
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  const ok = v => v !== null && v !== undefined && !['unknown', 'unavailable', ''].includes(String(v));
      const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let t = 0, n = 0;
  for (const m of (at('averages', 'averages') || [])) {
    const v = num(m.average), sur = num(m.out_of) || 20;
    if (v !== null) { t += v * 20 / sur; n++; }
  }
  const officielle = num(st('overall_average'));
  const passee = Object.keys(states).filter(k => k.startsWith(p + 'overall_average_') && num(states[k].state) !== null).sort().pop();
  const court = k => { const m = k.slice(p.length + 16).match(/^([ts])[a-z]*_(\d+)/); return m ? m[1].toUpperCase() + m[2] : ''; };
  const fmt = v => v.toFixed(2).replace('.', ',');
  const moy = officielle !== null ? fmt(officielle) : n ? fmt(t / n) : passee ? fmt(num(states[passee].state)) : '–';
  const moyLab = officielle === null && !n && passee ? 'Moyenne générale ' + court(passee) : 'Moyenne générale';
  const now = Date.now();
  const dateKey = date => {
    const value = new Date(date);
    if (!Number.isFinite(value.getTime())) return '';
    return value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0');
  };
  const localTodayKey = dateKey(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowKey = dateKey(tomorrowDate);
  const candidates = [
    ...(at('today_s_timetable', 'lessons') || []),
    ...(at('tomorrow_s_timetable', 'lessons') || []),
    ...(at('next_day_s_timetable', 'lessons') || []),
  ].map(lesson => {
    const key = dateKey(lesson.start_at);
    const label = key === localTodayKey ? "Aujourd'hui" : key === tomorrowKey ? 'Demain' : new Date(lesson.start_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return { ...lesson, dayLabel: label };
  }).filter(lesson => {
    const end = new Date(lesson.end_at || lesson.start_at).getTime();
    return !lesson.canceled && Number.isFinite(end) && end >= now;
  }).sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());
  const nextLesson = candidates[0];
  const alarmRaw = st('next_alarm');
  let reveil = 'Non configuré';
  if (ok(alarmRaw)) {
    try {
      const ad = new Date(alarmRaw);
      if (!isNaN(ad.getTime())) {
        reveil = ad.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      }
    } catch (e) {}
  }
  const classe = st('class') || at('class', 'class_name') || '';
  const periode = st('current_period') || '';
  const discState = states[p + 'discussions'];
  const unreadMsg = discState
    ? (num(st('discussions')) ?? num(discState.attributes && (discState.attributes.unread_messages || discState.attributes.unread)) ?? 0)
    : 0;
  const hwSeen = new Set();
  const hw = [
    ...((((states[p + 'homework'] || {}).attributes || {}).homework) || []),
    ...((((states[p + 'period_s_homework'] || {}).attributes || {}).homework) || []),
  ].filter(item => {
    const key = [item.date, item.subject, item.short_description || item.description].join('|');
    if (hwSeen.has(key)) return false;
    hwSeen.add(key);
    return true;
  });
  const hwTodo = hw.filter(h => !h.done && !h.finished).length;
  const infos = ((states[p + 'information_and_surveys'] || {}).attributes || {}).information_and_surveys || [];
  const nonLues = infos.filter(i => !i.read).length;
  const greeting = new Date().getHours() < 12 ? 'Bonjour' : new Date().getHours() < 18 ? 'Bon après-midi' : 'Bonsoir';
  const nextTitle = nextLesson ? esc(nextLesson.lesson || 'Cours') : 'Aucun cours proche';
  const nextDetail = nextLesson
    ? esc(nextLesson.dayLabel + ' · ' + (nextLesson.start_time || 'horaire à confirmer') + (nextLesson.classroom ? ' · salle ' + nextLesson.classroom : ''))
    : 'Votre emploi du temps est à jour';
  return variables.css + \`
  <div class="hero">
    <div class="hero-top">
      <div style="flex:1;min-width:0">
        <div class="hero-kicker">\${greeting} · PRONOTE</div>
        <div class="hero-name">\${esc(prenom)}</div>
        <div class="hero-meta">\${[classe, periode, etablissement].filter(Boolean).map(esc).join(' · ') || 'Espace scolaire'}</div>
      </div>
      <div class="hero-score">
        <strong>\${moy}</strong>
        <span>\${esc(moyLab)} · /20</span>
      </div>
    </div>
    <div class="hero-metrics">
      <div class="hero-metric">
        <div class="hero-label">Prochain cours</div>
        <div class="hero-value">\${nextTitle}</div>
        <div class="hero-detail">\${nextDetail}</div>
      </div>
      <div class="hero-metric">
        <div class="hero-label">Travail à faire</div>
        <div class="hero-value">\${hwTodo} devoir\${hwTodo === 1 ? '' : 's'}</div>
        <div class="hero-detail">Devoirs non terminés</div>
      </div>
      <div class="hero-metric">
        <div class="hero-label">À consulter</div>
        <div class="hero-value">\${(unreadMsg || 0) + nonLues} élément\${(unreadMsg || 0) + nonLues === 1 ? '' : 's'}</div>
        <div class="hero-detail">\${unreadMsg || 0} message\${unreadMsg === 1 ? '' : 's'} · \${nonLues} info\${nonLues === 1 ? '' : 's'}</div>
      </div>
      <div class="hero-metric">
        <div class="hero-label">Réveil Pronote</div>
        <div class="hero-value">\${reveil}</div>
        <div class="hero-detail">Prochaine alarme enregistrée</div>
      </div>
    </div>
  </div>\`;
]]]`);

    // ── Templates button-card ─────────────────────────────────
    const buttonCardTemplates = {
      pronote_core: {
        show_name: false, show_icon: false, show_state: false,
        triggers_update: triggers,
        tap_action: { action: "none" },
        hold_action: { action: "none" },
        styles: {
          grid: [
            { "grid-template-areas": '"html"' },
            { "grid-template-columns": "1fr" },
            { "grid-template-rows": "auto" },
          ],
          custom_fields: {
            html: [
              { "text-align": "left" },
              { "justify-self": "stretch" },
              { "white-space": "normal" },
              { "font-size": "14px" },
              { "line-height": "1.35" },
            ],
          },
        },
        variables: { css: css },
      },
      pronote_base: {
        template: "pronote_core",
        styles: {
          card: [
            { padding: "18px" },
            { "border-radius": "24px" },
            { background: "var(--ha-card-background, var(--card-background-color, #fff))" },
            { border: "1px solid var(--divider-color, rgba(127,127,127,0.14))" },
            { "box-shadow": "0 8px 28px rgba(15,23,42,0.08)" },
            { transition: "box-shadow 180ms ease, transform 180ms ease" },
            { cursor: "default" },
            { "pointer-events": "auto" },
          ],
        },
      },
      pronote_hero: {
        template: "pronote_core",
        styles: {
          card: [
            { padding: "0" },
            { "border-radius": "22px" },
            { overflow: "hidden" },
            { border: "none" },
            { cursor: "default" },
            { "pointer-events": "auto" },
          ],
        },
      },
      pronote_tab: {
        show_name: true, show_icon: false, show_state: false,
        styles: {
          card: [
            { padding: "11px 16px" },
            { "border-radius": "16px" },
            { background: "var(--ha-card-background, var(--card-background-color, #fff))" },
            { border: "1px solid var(--divider-color, rgba(127,127,127,0.16))" },
            { "box-shadow": "none" },
            { "font-weight": "700" },
            { "min-height": "46px" },
          ],
          name: [{ "font-size": "14px" }],
        },
        state: [{
          operator: "template",
          value: "[[[ return !!entity && entity.state === name ]]]",
          styles: {
            card: [
              { background: "linear-gradient(120deg, #0284c7, #4f46e5)" },
              { color: "#fff" },
              { border: "1px solid transparent" },
              { "box-shadow": "0 6px 18px rgba(79,70,229,.24)" },
            ],
          },
        }],
      },
      pronote_edt: { template: "pronote_base", custom_fields: { html: edtHtml } },
    };

    // ── Cartes onglets enfants ────────────────────────────────
    const tabsCards = children.map((child) => ({
      type: "custom:button-card",
      template: "pronote_tab",
      name: child.name,
      entity: SEL,
      grid_options: { columns: 4, rows: 1 },
      tap_action: {
        action: "call-service",
        service: "select.select_option",
        service_data: { entity_id: SEL, option: child.name },
      },
    }));

    // ── Vues ──────────────────────────────────────────────────
    const card = (template, html, columns = "full") => ({
      type: "custom:button-card",
      template,
      grid_options: { columns, rows: "auto" },
      custom_fields: { html },
    });

    const views = [{
      title: "Pronote",
      path: "pronote",
      icon: "mdi:school",
      type: "sections",
      max_columns: 3,
      sections: [
        { type: "grid", column_span: 3, cards: tabsCards },
        { type: "grid", column_span: 3, cards: [card("pronote_hero", heroHtml)] },
        {
          type: "grid",
          column_span: 3,
          cards: [
            card("pronote_base", agendaHtml, 8),
            card("pronote_base", summaryHtml, 4),
          ],
        },
        {
          type: "grid",
          column_span: 3,
          cards: [
            card("pronote_edt", edtHtml, 8),
            card("pronote_base", cantineHtml, 4),
          ],
        },
        {
          type: "grid",
          column_span: 3,
          cards: [
            card("pronote_base", evalHtml, 6),
            card("pronote_base", notesHtml, 6),
          ],
        },
        {
          type: "grid",
          column_span: 3,
          cards: [
            card("pronote_base", moyHtml, 6),
            card("pronote_base", evolutionHtml, 6),
          ],
        },
        {
          type: "grid",
          column_span: 3,
          cards: [
            card("pronote_base", devoirsHtml, 6),
            card("pronote_base", infosHtml, 6),
          ],
        },
        {
          type: "grid",
          column_span: 3,
          cards: [
            card("pronote_base", vieHtml, 6),
            card("pronote_base", statusHtml, 6),
          ],
        },
      ],
    }];

    return { button_card_templates: buttonCardTemplates, views };
  }
}

// Redéfinit l'élément si Home Assistant a remplacé window.customElements
// entre-temps (registre scoped). Vérifie périodiquement pendant 30 s.
(function defineStrategyWhenReady() {
  const TAG = "ll-strategy-dashboard-pronote";

  const defineIfMissing = () => {
    if (!customElements.get(TAG)) {
      try {
        customElements.define(TAG, PronoteDashboardStrategy);
      } catch (e) {
        // Déjà défini dans ce registre entre-temps → on ignore.
      }
    }
  };

  defineIfMissing();

  // Si HA remplace le registre après le premier define, on redéfinit.
  let tries = 0;
  const interval = setInterval(() => {
    defineIfMissing();
    if (++tries >= 300) clearInterval(interval); // 30 s max
  }, 100);
})();

window.customStrategies = window.customStrategies || [];
window.customStrategies.push({
  type: "pronote",
  strategyType: "dashboard",
  name: "Pronote Dashboard",
  description: "Dashboard multi-enfants généré dynamiquement.",
  documentationURL: "https://github.com/MX10-AC2N/ha-pronote-dashboard",
});
