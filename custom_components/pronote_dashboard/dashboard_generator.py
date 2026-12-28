"""Generate the Lovelace YAML dashboard for configured children.

LEGACY / optional fallback only.
The primary dashboard is generated at runtime by
`www/pronote-dashboard-strategy.js` (Lovelace strategy).
Keep this file for power users who call `pronote_dashboard.install_dashboard`.
"""



from __future__ import annotations

from textwrap import dedent

from .const import CONF_NAME, CONF_PREFIX


def generate_dashboard_yaml(
    children: list[dict],
    select_entity_id: str = "select.pronote_dashboard_enfant",
    config_entity_id: str = "sensor.pronote_dashboard_configuration",
) -> str:
    """Return full lovelace YAML as string."""

    # triggers_update: all prefixes × key sensors
    sensor_suffixes = [
        "today_s_timetable",
        "next_day_s_timetable",
        "period_s_timetable",
        "grades",
        "averages",
        "overall_average",
        "evaluations",
        "absences",
        "delays",
        "punishments",
        "menus",
        "information_and_surveys",
        "class",
        "current_period",
        "homework",
        "period_s_homework",
        "next_alarm",
        "discussions",
    ]
    triggers: list[str] = [select_entity_id, config_entity_id]
    for child in children:
        prefix = child[CONF_PREFIX]
        for suf in sensor_suffixes:
            triggers.append(f"{prefix}{suf}")

    triggers_yaml = "\n".join(f"      - {t}" for t in triggers)

    # Tab cards
    tab_cards = []
    for child in children:
        name = child[CONF_NAME]
        tab_cards.append(
            dedent(
                f"""\
                - type: custom:button-card
                  template: pronote_tab
                  name: {name}
                  entity: {select_entity_id}
                  tap_action:
                    action: call-service
                    service: select.select_option
                    service_data:
                      entity_id: {select_entity_id}
                      option: "{name}"
                """
            )
        )
    tabs_block = "\n".join(tab_cards)

    # Core resolve JS used in every content card
    resolve_js = f"""
                  const CFG = '{config_entity_id}';
                  const SEL = '{select_entity_id}';
                  const cfg = states[CFG];
                  const children = (cfg && cfg.attributes && cfg.attributes.children) || [];
                  const sel = states[SEL];
                  const selectedName = (sel && sel.state && sel.state !== 'unknown' && sel.state !== 'unavailable') ? sel.state : (children[0] && children[0].name);
                  const child = children.find(c => c.name === selectedName) || children[0] || {{}};
                  const p = child.prefix || 'sensor.pronote_';
                  const prenom = child.name || 'Élève';
                  const etablissement = child.school || '';
"""

    return f"""# Pronote Dashboard v2 — généré automatiquement par l'intégration
# Ne pas éditer à la main : relancez le service pronote_dashboard.install_dashboard
# après un changement d'enfants.
#
# Prérequis : custom:button-card + intégration Pronote (delphiki)

button_card_templates:

  pronote_core:
    show_name: false
    show_icon: false
    show_state: false
    triggers_update:
{triggers_yaml}
    tap_action:
      action: none
    hold_action:
      action: none
    styles:
      grid:
        - grid-template-areas: '"html"'
        - grid-template-columns: 1fr
        - grid-template-rows: auto
      custom_fields:
        html:
          - text-align: left
          - justify-self: stretch
          - white-space: normal
          - font-size: 14px
          - line-height: 1.35
    variables:
      css: |
        <style>
          ha-icon {{ margin:0 !important; flex:none; }}
          .t {{ display:flex; align-items:center; gap:10px; font-size:16px; font-weight:700; margin-bottom:12px; }}
          .t .ic {{ width:34px; height:34px; border-radius:11px; display:flex; align-items:center; justify-content:center; color:#fff; }}
          .t .ic ha-icon {{ --mdc-icon-size:20px; }}
          .t .droite {{ margin-left:auto; font-size:12px; font-weight:500; opacity:.65; }}
          .row {{ display:flex; align-items:center; gap:12px; padding:9px 12px; border-radius:14px; background:rgba(127,127,127,.09); margin-bottom:7px; }}
          .grow {{ flex:1; min-width:0; }}
          .mat {{ font-weight:600; overflow:hidden; text-overflow:ellipsis; }}
          .sub {{ font-size:12px; opacity:.65; }}
          .pill {{ font-size:11px; font-weight:700; padding:3px 9px; border-radius:999px; white-space:nowrap; }}
          .h {{ display:flex; flex-direction:column; align-items:center; min-width:46px; font-variant-numeric:tabular-nums; }}
          .h span {{ font-size:11px; opacity:.6; }}
          .annule .mat {{ text-decoration:line-through; opacity:.6; }}
          .passe {{ opacity:.45; }}
          .encours {{ box-shadow:0 0 0 2px #43a047 inset; }}
          .badge {{ min-width:48px; height:48px; border-radius:14px; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:17px; line-height:1; }}
          .badge small {{ font-size:10px; font-weight:600; opacity:.85; margin-top:3px; }}
          .bar {{ position:relative; height:8px; border-radius:99px; background:rgba(127,127,127,.2); margin-top:6px; }}
          .fill {{ position:absolute; left:0; top:0; bottom:0; border-radius:99px; }}
          .mark {{ position:absolute; top:-3px; width:3px; height:14px; border-radius:2px; background:var(--primary-text-color); opacity:.7; }}
          .jour {{ font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:.06em; opacity:.6; margin:12px 0 6px; }}
          .jour:first-of-type {{ margin-top:0; }}
          .vide {{ text-align:center; padding:18px; opacity:.6; }}
          .alerte {{ padding:8px 12px; border-radius:12px; background:rgba(229,57,53,.15); color:#e53935; font-weight:600; margin-bottom:10px; }}
          .stats {{ display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px; }}
          .stat {{ text-align:center; padding:10px 4px; border-radius:14px; background:rgba(127,127,127,.09); }}
          .stat b {{ display:block; font-size:22px; }}
          .stat span {{ font-size:11px; opacity:.65; }}
          .dot {{ width:10px; height:10px; border-radius:50%; flex:none; }}
          .acq {{ display:inline-block; font-size:10px; font-weight:800; padding:2px 6px; border-radius:6px; margin:3px 3px 0 0; color:#fff; }}
          .menu {{ padding:10px 12px; border-radius:14px; background:rgba(127,127,127,.09); margin-bottom:8px; }}
          .menu div {{ margin-top:3px; }}
          input.sel {{ display:none; }}
          .panel {{ display:none; }}
          .nav {{ margin-left:auto; display:flex; align-items:center; gap:6px; }}
          .nav label {{ width:36px; height:36px; touch-action:manipulation; -webkit-tap-highlight-color:transparent; border-radius:10px; display:flex; align-items:center; justify-content:center; cursor:pointer; background:rgba(127,127,127,.16); font-size:20px; font-weight:700; user-select:none; }}
          .nav label:hover {{ background:rgba(127,127,127,.3); }}
          .nav label.off {{ opacity:.25; cursor:default; }}
          .pts {{ display:flex; gap:4px; }}
          .pts span {{ width:6px; height:6px; border-radius:50%; background:rgba(127,127,127,.4); }}
          .pts span.on {{ background:var(--primary-text-color); }}
          .tabs {{ margin-left:auto; display:flex; gap:4px; }}
          .tabs label {{ min-width:34px; height:30px; padding:0 8px; border-radius:9px; display:flex; align-items:center; justify-content:center; cursor:pointer; background:rgba(127,127,127,.16); font-size:12px; font-weight:700; user-select:none; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }}
          .tabs label:hover {{ background:rgba(127,127,127,.3); }}
          .tabs label.on {{ background:#0ea5e9; color:#fff; cursor:default; }}
        </style>

  pronote_base:
    template: pronote_core
    styles:
      card:
        - padding: 16px
        - border-radius: 22px
        - background: linear-gradient(160deg, rgba(127,127,127,0.10), rgba(127,127,127,0.03))
        - border: 1px solid rgba(127,127,127,0.18)
        - box-shadow: 0 10px 30px rgba(0,0,0,0.18)
        - cursor: default
        - pointer-events: auto

  pronote_hero:
    template: pronote_core
    styles:
      card:
        - padding: 0
        - border-radius: 22px
        - overflow: hidden
        - border: none
        - cursor: default
        - pointer-events: auto

  pronote_tab:
    show_name: true
    show_icon: false
    show_state: false
    styles:
      card:
        - padding: 10px 16px
        - border-radius: 14px
        - font-weight: 700
      name:
        - font-size: 14px
    state:
      - operator: template
        value: '[[[ return entity && entity.state === variables.name || entity.state === name ]]]'
        styles:
          card:
            - background: "#0ea5e9"
            - color: "#fff"
            - box-shadow: 0 4px 14px rgba(14,165,233,.35)

  pronote_edt:
    template: pronote_base
    custom_fields:
      html: |
        [[[
{resolve_js}
          const lecons = e => (states[p + e] && states[p + e].attributes.lessons) || [];
          const cle = c => String(c.start_at).slice(0, 10);
          const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          const now = new Date();
          const ajK = iso(now);
          const dem = new Date(now); dem.setDate(dem.getDate() + 1);
          const demK = iso(dem);
          const parJour = {{}};
          for (const c of lecons('period_s_timetable')) (parJour[cle(c)] = parJour[cle(c)] || []).push(c);
          for (const e of ['today_s_timetable', 'next_day_s_timetable']) {{ const l = lecons(e); if (l.length) parJour[cle(l[0])] = l; }}
          const dates = Object.keys(parJour).filter(k => k >= ajK).sort().slice(0, 7);
          const entete = (titre, sous, nav) => `<div class="t"><div class="ic" style="background:#4f46e5"><ha-icon icon="mdi:calendar-clock"></ha-icon></div>
            <div style="line-height:1.15">${{titre}}<div class="sub" style="font-weight:500">${{sous}}</div></div>${{nav || ''}}</div>`;
          if (!dates.length) return variables.css + entete('Emploi du temps', '') + `<div class="vide">Pas de cours à venir 🎉</div>`;
          let def = 0;
          if (dates[0] === ajK && dates.length > 1) {{
            const fin = Math.max(...parJour[ajK].map(c => new Date(c.end_at).getTime()));
            if (now.getTime() > fin) def = 1;
          }}
          const fl = (id, txt) => `<label for="${{id}}" onclick="this.getRootNode().getElementById('${{id}}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">${{txt}}</label>`;
          let css = '<style>', radios = '', panels = '';
          dates.forEach((k, i) => {{
            let cours = parJour[k].slice().sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
            cours = cours.filter(c => {{
              if (!c.canceled) return true;
              return !cours.some(r => !r.canceled && r.lesson === c.lesson && r.start_at === c.start_at && r.end_at === c.end_at);
            }});
            const [y, m, d] = k.split('-');
            const date = new Date(+y, m - 1, +d);
            const titre = k === ajK ? "Aujourd'hui" : k === demK ? 'Demain' : date.toLocaleDateString('fr-FR', {{ weekday: 'long' }}).replace(/^./, s => s.toUpperCase());
            const sous = date.toLocaleDateString('fr-FR', [ajK, demK].includes(k) ? {{ weekday: 'long', day: 'numeric', month: 'long' }} : {{ day: 'numeric', month: 'long' }});
            radios += `<input type="radio" class="sel" name="edt" id="edt${{i}}" ${{i === def ? 'checked' : ''}}>`;
            css += `#edt${{i}}:checked ~ .p${{i}} {{ display:block; }} `;
            const nav = `<div class="nav">${{i > 0 ? fl('edt' + (i - 1), '‹') : '<label class="off">‹</label>'}}
              <div class="pts">${{dates.map((_, j) => `<span class="${{j === i ? 'on' : ''}}"></span>`).join('')}}</div>
              ${{i < dates.length - 1 ? fl('edt' + (i + 1), '›') : '<label class="off">›</label>'}}</div>`;
            let corps = '';
            const annules = cours.filter(c => c.canceled).length;
            if (annules) corps += `<div class="alerte">⚠️ ${{annules}} cours annulé${{annules > 1 ? 's' : ''}}</div>`;
            for (const c of cours) {{
              const deb = new Date(c.start_at), fin = new Date(c.end_at);
              const encours = now >= deb && now < fin;
              const passe = now >= fin;
              const coul = c.canceled ? '#e53935' : '#fb8c00';
              const statut = c.status ? `<span class="pill" style="background:${{coul}}26;color:${{coul}}">${{c.status}}</span>` : '';
              const live = encours ? `<span class="pill" style="background:#43a04726;color:#43a047">en cours</span>` : '';
              corps += `<div class="row ${{c.canceled ? 'annule' : ''}} ${{passe ? 'passe' : ''}} ${{encours ? 'encours' : ''}}" style="border-left:5px solid ${{c.background_color || '#888'}}">
                <div class="h"><b>${{c.start_time}}</b><span>${{c.end_time}}</span></div>
                <div class="grow"><div class="mat">${{c.lesson}}${{c.test ? ' 📝' : ''}}</div>
                <div class="sub">${{c.teacher_name || ''}}${{c.classroom ? ' · ' + c.classroom : ''}}</div></div>${{live}}${{statut}}</div>`;
            }}
            panels += `<div class="panel p${{i}}">${{entete(titre, sous, nav)}}${{corps}}</div>`;
          }});
          return variables.css + css + '</style>' + radios + panels;
        ]]]

views:
  - title: Pronote
    path: pronote
    icon: mdi:school
    type: sections
    max_columns: 3
    sections:

      # ---- Onglets enfants ----
      - type: grid
        column_span: 3
        cards:
{tabs_block}

      # ---- Bandeau ----
      - type: grid
        column_span: 3
        cards:
          - type: custom:button-card
            template: pronote_hero
            grid_options: &plein
              columns: full
              rows: auto
            custom_fields:
              html: |
                [[[
{resolve_js}
                  const st = e => states[p + e] ? states[p + e].state : null;
                  const at = (e, a) => states[p + e] ? states[p + e].attributes[a] : null;
                  const num = v => {{ const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }};
                  const ok = v => v !== null && v !== undefined && !['unknown', 'unavailable'].includes(v);
                  let t = 0, n = 0;
                  for (const m of (at('averages', 'averages') || [])) {{
                    const v = num(m.average), sur = num(m.out_of) || 20;
                    if (v !== null) {{ t += v * 20 / sur; n++; }}
                  }}
                  const officielle = num(st('overall_average'));
                  const passee = Object.keys(states).filter(k => k.startsWith(p + 'overall_average_') && num(states[k].state) !== null).sort().pop();
                  const court = k => {{ const m = k.slice(p.length + 16).match(/^([ts])[a-z]*_(\\d+)/); return m ? m[1].toUpperCase() + m[2] : ''; }};
                  const fmt = v => v.toFixed(2).replace('.', ',');
                  const moy = officielle !== null ? fmt(officielle) : n ? fmt(t / n) : passee ? fmt(num(states[passee].state)) : '–';
                  const moyLab = officielle === null && !n && passee ? 'Moyenne générale ' + court(passee) : 'Moyenne générale';
                  const prochains = (at('next_day_s_timetable', 'lessons') || []).filter(c => !c.canceled);
                  const premier = prochains.length ? prochains[0] : null;
                  const debut = premier ? premier.start_time : '–';
                  const reveil = premier ? (premier.start_time >= '09:00' ? '07:30' : '06:30') : '–';
                  const jourReveil = premier ? new Date(premier.start_at).toLocaleDateString('fr-FR', {{ weekday: 'long' }}) : '';
                  const infos = ((states[p + 'information_and_surveys'] || {{}}).attributes || {{}}).information_and_surveys || [];
                  const nonLues = infos.filter(i => !i.read).length;
                  return variables.css + `
                    <div style="background:linear-gradient(135deg,#4f46e5,#0ea5e9);color:#fff;padding:22px 20px 18px;border-radius:22px">
                      <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px">
                        <div style="width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.3);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800">${{prenom.charAt(0).toUpperCase()}}</div>
                        <div style="flex:1"><div style="font-size:26px;font-weight:800;letter-spacing:-.02em">${{prenom}}</div>
                        <div style="opacity:.9">${{ok(st('class')) ? st('class') : ''}}${{ok(st('current_period')) ? ' · ' + st('current_period') : ''}}${{etablissement ? ' · ' + etablissement : ''}}</div></div>
                      </div>
                      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
                        <div style="background:rgba(255,255,255,.14);border-radius:14px;padding:12px;text-align:center"><div style="font-size:11px;opacity:.8">${{moyLab}}</div><div style="font-size:22px;font-weight:800">${{moy}}</div></div>
                        <div style="background:rgba(255,255,255,.14);border-radius:14px;padding:12px;text-align:center"><div style="font-size:11px;opacity:.8">Réveil ${{jourReveil}}</div><div style="font-size:22px;font-weight:800">${{reveil}}</div></div>
                        <div style="background:rgba(255,255,255,.14);border-radius:14px;padding:12px;text-align:center"><div style="font-size:11px;opacity:.8">Début cours</div><div style="font-size:22px;font-weight:800">${{debut}}</div></div>
                      </div>
                      ${{nonLues ? `<div style="margin-top:12px;background:rgba(255,255,255,.16);border-radius:12px;padding:10px 12px;font-weight:600">📬 ${{nonLues}} info${{nonLues > 1 ? 's' : ''}} non lue${{nonLues > 1 ? 's' : ''}}</div>` : ''}}
                    </div>`;
                ]]]

      # ---- Colonne 1 ----
      - type: grid
        cards:
          - type: custom:button-card
            template: pronote_edt
            grid_options: *plein

          - type: custom:button-card
            template: pronote_base
            grid_options: *plein
            custom_fields:
              html: |
                [[[
{resolve_js}
                  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                  const now = new Date(), ajK = iso(now);
                  const dem = new Date(now); dem.setDate(dem.getDate() + 1);
                  const demK = iso(dem);
                  const menus = (((states[p + 'menus'] || {{}}).attributes || {{}}).menus || [])
                    .filter(m => (m.is_lunch || m.is_dinner) && m.date >= ajK)
                    .sort((a, b) => a.date.localeCompare(b.date) || a.is_dinner - b.is_dinner);
                  const entete = (titre, sous, nav) => `<div class="t"><div class="ic" style="background:#ea580c"><ha-icon icon="mdi:silverware-fork-knife"></ha-icon></div>
                    <div style="line-height:1.15">${{titre}}<div class="sub" style="font-weight:500">${{sous}}</div></div>${{nav || ''}}</div>`;
                  if (!menus.length) return variables.css + entete('Cantine', '') + `<div class="vide">Pas de menu publié</div>`;
                  const plats = [['first_meal', '🥗', 'Entrée'], ['main_meal', '🍗', 'Plat'], ['side_meal', '🥔', 'Accompagnement'], ['cheese', '🧀', 'Fromage'], ['dessert', '🍰', 'Dessert'], ['other_meal', '➕', 'Autre']];
                  const fl = (id, txt) => `<label for="${{id}}" onclick="this.getRootNode().getElementById('${{id}}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">${{txt}}</label>`;
                  let css = '<style>', radios = '', panels = '';
                  menus.forEach((m, i) => {{
                    const [y, mo, d] = m.date.split('-');
                    const date = new Date(+y, mo - 1, +d);
                    const repas = m.is_dinner ? 'Dîner' : 'Cantine';
                    const titre = repas + ' ' + (m.date === ajK ? "aujourd'hui" : m.date === demK ? 'demain' : date.toLocaleDateString('fr-FR', {{ weekday: 'long' }}));
                    const sous = date.toLocaleDateString('fr-FR', [ajK, demK].includes(m.date) ? {{ weekday: 'long', day: 'numeric', month: 'long' }} : {{ day: 'numeric', month: 'long' }});
                    radios += `<input type="radio" class="sel" name="menu" id="menu${{i}}" ${{i === 0 ? 'checked' : ''}}>`;
                    css += `#menu${{i}}:checked ~ .mp${{i}} {{ display:block; }} `;
                    const nav = `<div class="nav">${{i > 0 ? fl('menu' + (i - 1), '‹') : '<label class="off">‹</label>'}}
                      <div class="pts">${{menus.map((_, j) => `<span class="${{j === i ? 'on' : ''}}"></span>`).join('')}}</div>
                      ${{i < menus.length - 1 ? fl('menu' + (i + 1), '›') : '<label class="off">›</label>'}}</div>`;
                    let corps = '';
                    for (const [key, emoji, label] of plats) {{
                      const items = m[key];
                      if (!items || !items.length) continue;
                      const txt = Array.isArray(items) ? items.join(', ') : String(items);
                      if (!txt.trim()) continue;
                      corps += `<div class="menu"><b>${{emoji}} ${{label}}</b><div class="sub">${{txt}}</div></div>`;
                    }}
                    panels += `<div class="panel mp${{i}}">${{entete(titre, sous, nav)}}${{corps || '<div class="vide">Menu non détaillé</div>'}}</div>`;
                  }});
                  return variables.css + css + '</style>' + radios + panels;
                ]]]

          - type: custom:button-card
            template: pronote_base
            grid_options: *plein
            custom_fields:
              html: |
                [[[
{resolve_js}
                  const s = states[p + 'evaluations'];
                  const evals = ((s && s.attributes.evaluations) || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8);
                  const color = {{ 'A+': '#16a34a', 'A': '#22c55e', 'B': '#eab308', 'C': '#f97316', 'D': '#ef4444' }};
                  let out = variables.css + `<div class="t"><div class="ic" style="background:#7c3aed"><ha-icon icon="mdi:checkbox-marked-circle-outline"></ha-icon></div>Évaluations</div>`;
                  if (!evals.length) return out + `<div class="vide">Aucune évaluation</div>`;
                  for (const e of evals) {{
                    const acqs = (e.acquisitions || []).map(a => `<span class="acq" style="background:${{color[a.level] || '#888'}}">${{a.level || '?'}}</span>`).join('');
                    out += `<div class="row" style="align-items:flex-start"><div class="grow"><div class="mat">${{e.subject || e.name || ''}}</div>
                      <div class="sub">${{e.date ? String(e.date).slice(0, 10).split('-').reverse().join('/') : ''}}${{e.name && e.subject ? ' · ' + e.name : ''}}</div>
                      <div style="margin-top:4px">${{acqs}}</div></div></div>`;
                  }}
                  return out;
                ]]]

      # ---- Colonne 2 ----
      - type: grid
        cards:
          - type: custom:button-card
            template: pronote_base
            grid_options: *plein
            custom_fields:
              html: |
                [[[
{resolve_js}
                  const P = p;
                  const per = Object.keys(states).filter(k => k.startsWith(P + 'grades_')).sort()
                    .map(k => ({{ e: k, nom: k.slice(P.length + 7) }}));
                  per.push({{ e: P + 'grades', nom: (states[P + 'current_period'] || {{}}).state || '' }});
                  const court = n => {{ const m = String(n).match(/^([ts])[a-zé]*[ _](\\d+)/i); return m ? m[1].toUpperCase() + m[2] : 'Actuel'; }};
                  const fl = (id, txt) => `<label for="${{id}}" onclick="this.getRootNode().getElementById('${{id}}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">${{txt}}</label>`;
                  const onglets = i => per.length < 2 ? '' : `<div class="tabs">${{per.map((pp, j) => j === i ? `<label class="on">${{court(pp.nom)}}</label>` : fl('pnote' + j, court(pp.nom))).join('')}}</div>`;
                  const num = v => {{ const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }};
                  const mat = t => {{ const x = String(t).split(' > '); return x.length === 2 && x[0] === x[1] ? x[0] : String(t); }};
                  let css = '<style>', radios = '', panels = '';
                  per.forEach((pp, i) => {{
                    const notes = (((states[pp.e] || {{}}).attributes || {{}}).grades || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
                    radios += `<input type="radio" class="sel" name="notes" id="pnote${{i}}" ${{i === per.length - 1 ? 'checked' : ''}}>`;
                    css += `#pnote${{i}}:checked ~ .n${{i}} {{ display:block; }} `;
                    let corps = '';
                    if (!notes.length) corps = `<div class="vide">Aucune note</div>`;
                    else {{
                      notes.forEach((g, idx) => {{
                        if (idx === 8) corps += `<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:600;opacity:.7">Voir les ${{notes.length - 8}} autres notes</summary>`;
                        const val = num(g.grade), sur = num(g.out_of) || 20;
                        const pct = val !== null ? val * 20 / sur : null;
                        const coul = pct === null ? '#888' : pct >= 10 ? '#16a34a' : pct >= 8 ? '#eab308' : '#dc2626';
                        const noteTxt = g.grade_out_of || (val !== null ? (String(g.grade) + '/' + (g.out_of || 20)) : '–');
                        corps += `<div class="row"><div class="badge" style="background:${{coul}}">${{noteTxt}}<small>/20</small></div>
                          <div class="grow"><div class="mat">${{mat(g.subject || '')}}</div>
                          <div class="sub">${{g.date ? String(g.date).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : ''}}${{g.coefficient ? ' · coef ' + g.coefficient : ''}}${{g.class_average ? ' · cl. ' + g.class_average : ''}}</div>
                          ${{g.comment ? `<div class="sub" style="margin-top:2px">${{g.comment}}</div>` : ''}}</div></div>`;
                        if (idx === notes.length - 1 && notes.length > 8) corps += `</details>`;
                      }});
                    }}
                    panels += `<div class="panel n${{i}}"><div class="t"><div class="ic" style="background:#e11d48"><ha-icon icon="mdi:school"></ha-icon></div>Dernières notes${{onglets(i)}}</div>${{corps}}</div>`;
                  }});
                  return variables.css + css + '</style>' + radios + panels;
                ]]]

          - type: custom:button-card
            template: pronote_base
            grid_options: *plein
            custom_fields:
              html: |
                [[[
{resolve_js}
                  const P = p;
                  const per = Object.keys(states).filter(k => k.startsWith(P + 'averages_')).sort()
                    .map(k => ({{ e: k, nom: k.slice(P.length + 9) }}));
                  per.push({{ e: P + 'averages', nom: (states[P + 'current_period'] || {{}}).state || '' }});
                  const court = n => {{ const m = String(n).match(/^([ts])[a-zé]*[ _](\\d+)/i); return m ? m[1].toUpperCase() + m[2] : 'Actuel'; }};
                  const fl = (id, txt) => `<label for="${{id}}" onclick="this.getRootNode().getElementById('${{id}}').checked = true" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onpointerdown="event.stopPropagation()" onpointerup="event.stopPropagation()" onmousedown="event.stopPropagation()">${{txt}}</label>`;
                  const onglets = i => per.length < 2 ? '' : `<div class="tabs">${{per.map((pp, j) => j === i ? `<label class="on">${{court(pp.nom)}}</label>` : fl('pmoy' + j, court(pp.nom))).join('')}}</div>`;
                  const num = v => {{ const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }};
                  const mat = t => {{ const x = String(t).split(' > '); return x.length === 2 && x[0] === x[1] ? x[0] : String(t); }};
                  let css = '<style>', radios = '', panels = '';
                  per.forEach((pp, i) => {{
                    const avgs = (((states[pp.e] || {{}}).attributes || {{}}).averages || []);
                    radios += `<input type="radio" class="sel" name="moy" id="pmoy${{i}}" ${{i === per.length - 1 ? 'checked' : ''}}>`;
                    css += `#pmoy${{i}}:checked ~ .m${{i}} {{ display:block; }} `;
                    let corps = '';
                    if (!avgs.length) corps = `<div class="vide">Pas de moyenne</div>`;
                    else for (const a of avgs) {{
                      const val = num(a.average), sur = num(a.out_of) || 20, cl = num(a.class_average);
                      if (val === null) continue;
                      const pct = Math.min(100, val * 100 / sur);
                      const clpct = cl !== null ? Math.min(100, cl * 100 / sur) : null;
                      const coul = cl !== null ? (val >= cl ? '#16a34a' : '#f97316') : '#0ea5e9';
                      corps += `<div style="margin-bottom:10px"><div class="mat">${{mat(a.subject || '')}}</div>
                        <div class="sub">${{String(a.average).replace('.', ',')}}${{sur !== 20 ? '/' + sur : ''}}${{cl !== null ? ' · classe ' + String(a.class_average).replace('.', ',') : ''}}</div>
                        <div class="bar"><div class="fill" style="width:${{pct}}%;background:${{coul}}"></div>
                        ${{clpct !== null ? `<div class="mark" style="left:${{clpct}}%"></div>` : ''}}</div></div>`;
                    }}
                    panels += `<div class="panel m${{i}}"><div class="t"><div class="ic" style="background:#0891b2"><ha-icon icon="mdi:chart-bar"></ha-icon></div>Moyennes${{onglets(i)}}</div>${{corps}}</div>`;
                  }});
                  return variables.css + css + '</style>' + radios + panels;
                ]]]

      # ---- Colonne 3 ----
      - type: grid
        cards:
          - type: custom:button-card
            template: pronote_base
            grid_options: *plein
            custom_fields:
              html: |
                [[[
{resolve_js}
                  const s = states[p + 'information_and_surveys'];
                  const infos = ((s && s.attributes.information_and_surveys) || []).slice()
                    .sort((a, b) => String(b.creation_date || b.start_date).localeCompare(String(a.creation_date || a.start_date)));
                  const nonLues = infos.filter(i => !i.read).length;
                  let out = variables.css + `<div class="t"><div class="ic" style="background:#2563eb"><ha-icon icon="mdi:email-newsletter"></ha-icon></div>Informations<span class="droite">${{nonLues}} non lue${{nonLues > 1 ? 's' : ''}}</span></div>`;
                  if (!infos.length) return out + `<div class="vide">Aucune information</div>`;
                  for (const i of infos.slice(0, 5)) {{
                    const [y, m, d] = String(i.creation_date || i.start_date || '').slice(0, 10).split('-');
                    const txt = String(i.content || '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
                    const court = txt.length > 140 ? txt.slice(0, 140) + '…' : txt;
                    out += `<div class="row" style="align-items:flex-start">
                      <span class="dot" style="margin-top:5px;background:${{i.read ? 'rgba(127,127,127,.4)' : '#2563eb'}}"></span>
                      <div class="grow"><div class="mat" style="${{i.read ? 'font-weight:500' : ''}}">${{i.title || 'Sans titre'}}${{i.survey ? ' 🗳️' : ''}}</div>
                      <div class="sub">${{i.author || ''}}${{d ? ' · ' + d + '/' + m : ''}}</div>
                      ${{court ? `<div class="sub" style="margin-top:3px">${{court}}</div>` : ''}}</div></div>`;
                  }}
                  return out;
                ]]]

          - type: custom:button-card
            template: pronote_base
            grid_options: *plein
            custom_fields:
              html: |
                [[[
{resolve_js}
                  const abs = ((states[p + 'absences'] || {{}}).attributes || {{}}).absences || [];
                  const ret = ((states[p + 'delays'] || {{}}).attributes || {{}}).delays || [];
                  const nonJ = abs.filter(a => !a.justified).length + ret.filter(r => !r.justified).length;
                  const dm = v => {{ const [y, m, d] = String(v).slice(0, 10).split('-'); return `${{d}}/${{m}}`; }};
                  let out = variables.css + `<div class="t"><div class="ic" style="background:#0d9488"><ha-icon icon="mdi:clipboard-account"></ha-icon></div>Vie scolaire</div>
                    <div class="stats">
                      <div class="stat"><b>${{abs.length}}</b><span>absence${{abs.length > 1 ? 's' : ''}}</span></div>
                      <div class="stat"><b>${{ret.length}}</b><span>retard${{ret.length > 1 ? 's' : ''}}</span></div>
                      <div class="stat"><b style="color:${{nonJ ? '#dc2626' : '#16a34a'}}">${{nonJ}}</b><span>non justifié${{nonJ > 1 ? 's' : ''}}</span></div>
                    </div>`;
                  const items = [
                    ...abs.map(a => ({{ date: String(a['from']), type: 'Absence', detail: a.hours || '', motif: a.reason, ok: a.justified, icone: 'mdi:account-off' }})),
                    ...ret.map(r => ({{ date: String(r.date), type: 'Retard', detail: r.minutes + ' min', motif: r.reasons, ok: r.justified, icone: 'mdi:clock-alert' }})),
                  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
                  if (!items.length) return out + `<div class="vide">Rien à signaler 👍</div>`;
                  for (const i of items) {{
                    const coul = i.ok ? '#16a34a' : '#dc2626';
                    out += `<div class="row"><ha-icon icon="${{i.icone}}" style="--mdc-icon-size:20px;color:${{coul}}"></ha-icon>
                      <div class="grow"><div class="mat">${{i.type}} · ${{dm(i.date)}}</div><div class="sub">${{i.detail}}${{i.motif ? ' · ' + i.motif : ''}}</div></div>
                      <span class="pill" style="background:${{coul}}26;color:${{coul}}">${{i.ok ? 'justifié' : 'non justifié'}}</span></div>`;
                  }}
                  return out;
                ]]]
"""
