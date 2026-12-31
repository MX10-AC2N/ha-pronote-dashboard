/* Pronote Dashboard — stratégie Lovelace + carte autonome.
 *
 * Contraintes de compatibilité (navigateurs de TV) : ce fichier est écrit en
 * ES2017 et servi tel quel, sans étape de build.
 *   - pas de `?.`, `??`, ni de décomposition d'objet `{...x}` ;
 *   - pas de `gap` sur flexbox, ni de clamp()/min()/max()/inset/aspect-ratio ;
 *   - aucune dépendance (button-card n'est plus nécessaire).
 * tests/check_dashboard_strategy.cjs vérifie ces règles.
 */
(function () {
  "use strict";

  const VERSION = "3.0.0";
  const STRATEGY_TAG = "ll-strategy-dashboard-pronote";
  const CARD_TAG = "pronote-dashboard-card";
  const DEFAULT_CFG = "sensor.pronote_dashboard_configuration";
  const DEFAULT_SEL = "select.pronote_dashboard_enfant";
  const ACCENTS = ["#5b5bd6", "#0d9488", "#db2777", "#d97706", "#2563eb"];
  const MISSING = ["unknown", "unavailable", "", "None"];

  /* ───────────────────────── Utilitaires ───────────────────────── */

  const arr = (v) => (Array.isArray(v) ? v : []);
  const obj = (v) => (v && typeof v === "object" ? v : {});
  const pad = (n) => (n < 10 ? "0" + n : String(n));
  const esc = (v) =>
    String(v === null || v === undefined ? "" : v).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]),
    );
  const clean = (v) =>
    String(v === null || v === undefined ? "" : v)
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const num = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const text = String(v).replace(",", ".").trim();
    return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
  };
  const fmtNum = (v, digits) => {
    if (v === null) return "–";
    return v.toFixed(digits === undefined ? 2 : digits).replace(".", ",");
  };
  const plural = (n, one, many) => n + " " + (n > 1 ? many || one + "s" : one);
  const color = (v, fallback) =>
    /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v || "")) ? v : fallback;
  const safeUrl = (v) => (/^https?:\/\//i.test(String(v || "")) ? String(v) : "");

  const dayKey = (value) => {
    if (value instanceof Date) {
      return value.getFullYear() + "-" + pad(value.getMonth() + 1) + "-" + pad(value.getDate());
    }
    const match = String(value || "").match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
  };
  const fromKey = (key) => {
    const p = key.split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  };
  const dayDiff = (key, todayKey) => {
    const a = key.split("-").map(Number);
    const b = todayKey.split("-").map(Number);
    return Math.round(
      (Date.UTC(a[0], a[1] - 1, a[2]) - Date.UTC(b[0], b[1] - 1, b[2])) / 86400000,
    );
  };
  const frDate = (key, options) => fromKey(key).toLocaleDateString("fr-FR", options);
  const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const relDay = (key, todayKey) => {
    const diff = dayDiff(key, todayKey);
    if (diff === 0) return "Aujourd’hui";
    if (diff === 1) return "Demain";
    if (diff === -1) return "Hier";
    return capitalize(frDate(key, { weekday: "long", day: "numeric", month: "long" }));
  };
  const shortDate = (key) => (key ? key.slice(8, 10) + "/" + key.slice(5, 7) : "");
  const hhmm = (date) => pad(date.getHours()) + ":" + pad(date.getMinutes());
  const minutesOf = (time) => {
    const m = String(time || "").match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const duration = (minutes) => {
    if (minutes < 60) return minutes + " min";
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h + " h" + (m ? " " + pad(m) : "");
  };

  /* ───────────────────────── Modèle de données ───────────────────────── */

  function findConfig(states) {
    const candidates = Object.keys(states).filter((id) => {
      if (id.indexOf("sensor.") !== 0) return false;
      const attributes = obj(states[id].attributes);
      return (
        Array.isArray(attributes.children) &&
        (attributes.config_entity_id === id || /_configuration(?:_\d+)?$/.test(id))
      );
    });
    const id =
      candidates.find(
        (c) => states[c].attributes.config_entity_id === c && states[c].attributes.children.length,
      ) ||
      candidates.find((c) => states[c].attributes.children.length) ||
      candidates[0] ||
      DEFAULT_CFG;
    const attributes = obj(obj(states[id]).attributes);
    return {
      entityId: id,
      found: !!states[id],
      selectEntityId: attributes.select_entity_id || DEFAULT_SEL,
      children: arr(attributes.children),
    };
  }

  function lessonsByDay(states, p) {
    const read = (suffix) => arr(obj(obj(states[p + suffix]).attributes).lessons);
    const byDay = {};
    const group = (list) => {
      const grouped = {};
      list.forEach((raw) => {
        const key = dayKey(raw && raw.start_at);
        if (key) (grouped[key] = grouped[key] || []).push(raw);
      });
      return grouped;
    };
    // Les capteurs « jour » sont prioritaires sur le capteur « période ».
    ["period_s_timetable", "next_day_s_timetable", "tomorrow_s_timetable", "today_s_timetable"].forEach(
      (suffix) => Object.assign(byDay, group(read(suffix))),
    );
    Object.keys(byDay).forEach((key) => {
      const all = byDay[key];
      byDay[key] = all
        .filter(
          (l) =>
            !l.canceled ||
            !all.some((o) => !o.canceled && o.start_at === l.start_at && o.lesson === l.lesson),
        )
        .map((l) => ({
          date: key,
          start: new Date(l.start_at),
          end: new Date(l.end_at || l.start_at),
          startTime: l.start_time || hhmm(new Date(l.start_at)),
          endTime: l.end_time || hhmm(new Date(l.end_at || l.start_at)),
          subject: l.lesson || "Cours",
          teacher: l.teacher_name || "",
          room: l.classroom || "",
          canceled: !!l.canceled,
          status: l.status || "",
          test: !!l.test,
          detention: !!l.detention,
          color: color(l.background_color, "#8b8fa8"),
        }))
        .sort((a, b) => a.start - b.start);
    });
    return byDay;
  }

  function homeworkList(states, p) {
    const seen = new Set();
    const out = [];
    ["homework", "period_s_homework"].forEach((suffix) => {
      arr(obj(obj(states[p + suffix]).attributes).homework).forEach((h) => {
        if (!h) return;
        const date = dayKey(h.date);
        const description = clean(h.description || h.short_description);
        const subject = h.subject || "Devoir";
        const id = date + "|" + subject + "|" + description;
        if (seen.has(id)) return;
        seen.add(id);
        out.push({
          date,
          subject,
          description,
          done: !!h.done,
          color: color(h.background_color, "#db2777"),
          files: arr(h.files)
            .map((f) => ({ name: obj(f).name || "Fichier", url: safeUrl(obj(f).url) }))
            .filter((f) => f.url),
        });
      });
    });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  /* Périodes connues : suffixes « grades_trimestre_1 », etc. + période courante. */
  function periods(states, p) {
    const attr = (id, name) => obj(obj(states[id]).attributes)[name];
    const ids = [];
    const pattern = /^(?:grades|averages)_((?:trimestre|semestre|mi_semestre)_\d+)$/;
    Object.keys(states).forEach((id) => {
      if (id.indexOf(p) !== 0) return;
      const match = id.slice(p.length).match(pattern);
      // Les anciens capteurs « indisponibles » d'une année passée sont ignorés.
      if (match && states[id].state !== "unavailable" && ids.indexOf(match[1]) < 0) ids.push(match[1]);
    });
    ids.sort();
    const current = obj(states[p + "current_period"]).state;
    const label = (id) => {
      const parts = id.split("_");
      return capitalize(parts.slice(0, -1).join("-")) + " " + parts[parts.length - 1];
    };
    const list = ids.map((id) => ({ id, name: label(id), suffix: "_" + id }));
    list.push({
      id: "current",
      name: current && MISSING.indexOf(current) < 0 ? current : "Période actuelle",
      suffix: "",
    });
    return list.map((period) => {
      const grades = arr(attr(p + "grades" + period.suffix, "grades"))
        .map((g) => ({
          date: dayKey(g.date),
          subject: g.subject || "",
          comment: clean(g.comment),
          raw: g.grade === null || g.grade === undefined ? "" : String(g.grade),
          value: num(g.grade),
          outOf: num(g.out_of) || 20,
          coefficient: num(g.coefficient),
          classAverage: num(g.class_average),
          min: num(g.min),
          max: num(g.max),
        }))
        .sort((a, b) => b.date.localeCompare(a.date));
      const averages = arr(attr(p + "averages" + period.suffix, "averages")).map((a) => {
        const outOf = num(a.out_of) || 20;
        const to20 = (v) => (num(v) === null ? null : (num(v) * 20) / outOf);
        return {
          subject: a.subject || "Matière",
          value: to20(a.average),
          classValue: to20(a.class !== undefined ? a.class : a.class_average),
          color: color(a.background_color, "#8b8fa8"),
        };
      });
      const weighted = averages.filter((a) => a.value !== null);
      let overall = num(obj(states[p + "overall_average" + period.suffix]).state);
      const computed = overall === null && weighted.length > 0;
      if (computed) overall = weighted.reduce((s, a) => s + a.value, 0) / weighted.length;
      return { id: period.id, name: period.name, grades, averages, overall, computed };
    });
  }

  function schoolLife(states, p) {
    const collect = (kind) => {
      const pattern = new RegExp("^" + kind + "(?:_(?:trimestre|semestre|mi_semestre)_\\d+)?$");
      const seen = new Set();
      const out = [];
      Object.keys(states)
        .filter((id) => id.indexOf(p) === 0 && pattern.test(id.slice(p.length)))
        .sort()
        .forEach((id) => {
          arr(obj(states[id].attributes)[kind]).forEach((item) => {
            const key = JSON.stringify(item);
            if (!seen.has(key)) {
              seen.add(key);
              out.push(item);
            }
          });
        });
      return out;
    };
    const list = (v) =>
      Array.isArray(v) ? v.join(", ") : clean(v).replace(/['"],\s*['"]/g, ", ").replace(/^\[?['"]|['"]\]?$/g, "");
    const span = (v) => {
      const m = String(v || "").match(/^(\d+):(\d{2}):\d{2}$/);
      return m ? duration(Number(m[1]) * 60 + Number(m[2])) : v && v !== "None" ? v : "";
    };
    const absences = collect("absences").map((a) => ({
      type: "Absence",
      date: dayKey(a.from),
      detail: [
        a.hours ? String(a.hours) : "",
        dayKey(a.to) && dayKey(a.to) !== dayKey(a.from) ? "jusqu’au " + shortDate(dayKey(a.to)) : "",
      ]
        .filter(Boolean)
        .join(" · "),
      reason: list(a.reason),
      justified: !!a.justified,
    }));
    const delays = collect("delays").map((d) => ({
      type: "Retard",
      date: dayKey(d.date),
      detail: d.minutes !== null && d.minutes !== undefined ? d.minutes + " min" : "",
      reason: list(d.justification || d.reasons),
      justified: !!d.justified,
    }));
    const punishments = collect("punishments").map((x) => ({
      type: "Sanction",
      date: dayKey(x.date),
      detail: [x.nature, span(x.duration), x.homework].filter(Boolean).join(" · "),
      reason: list(x.reasons || x.circumstances),
      justified: null,
    }));
    const events = absences.concat(delays, punishments).sort((a, b) => b.date.localeCompare(a.date));
    return {
      events,
      absences: absences.length,
      delays: delays.length,
      punishments: punishments.length,
      unjustified: absences.concat(delays).filter((e) => !e.justified).length,
    };
  }

  function buildModel(states, child, now) {
    const p = child.prefix || "sensor.pronote_";
    const attributes = (suffix) => obj(obj(states[p + suffix]).attributes);
    const state = (suffix) => {
      const value = obj(states[p + suffix]).state;
      return value === undefined || MISSING.indexOf(value) >= 0 ? "" : String(value);
    };
    const todayKey = dayKey(now);
    const byDay = lessonsByDay(states, p);
    const days = Object.keys(byDay).filter((k) => k >= todayKey).sort();
    const upcoming = [];
    days.forEach((k) => byDay[k].forEach((l) => !l.canceled && l.end > now && upcoming.push(l)));
    const next = upcoming[0] || null;

    // Journée mise en avant : aujourd'hui tant qu'il reste un cours, sinon la suivante.
    let focusDay = null;
    if (next) focusDay = next.date;
    else if (byDay[todayKey]) focusDay = todayKey;

    const homework = homeworkList(states, p);
    const todo = homework.filter((h) => !h.done);
    const allPeriods = periods(states, p);
    const current = allPeriods[allPeriods.length - 1];
    const previous = allPeriods
      .slice(0, -1)
      .filter((x) => x.overall !== null)
      .pop();

    const menus = arr(attributes("menus").menus)
      .filter((m) => m && (m.is_lunch || m.is_dinner) && dayKey(m.date) >= todayKey)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.is_dinner - b.is_dinner);

    const infos = arr(attributes("information_and_surveys").information_and_surveys)
      .map((i) => ({
        title: i.title || "Sans titre",
        author: i.author || "",
        date: dayKey(i.creation_date || i.start_date),
        content: clean(i.content),
        read: !!i.read,
        survey: !!i.survey,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const discussionAttr = attributes("discussions");
    const discussions = arr(discussionAttr.discussions).map((d) => {
      const messages = arr(d.unread_messages);
      const last = obj(messages[messages.length - 1]);
      return {
        subject: d.subject || "Sans objet",
        creator: d.creator || "",
        unread: Number(d.unread) || 0,
        excerpt: clean(last.content),
      };
    });

    const evaluations = arr(attributes("evaluations").evaluations)
      .map((e) => ({
        date: dayKey(e.date),
        subject: e.subject || "",
        name: e.name || "",
        acquisitions: arr(e.acquisitions).map((a) => ({
          level: String(a.abbreviation || a.level || "?"),
          name: a.name || a.level || "",
        })),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const alarmRaw = state("next_alarm");
    const alarm = alarmRaw ? new Date(alarmRaw) : null;
    const updated = attributes("today_s_timetable").updated_at;
    const tests = upcoming.filter((l) => l.test);

    // « unavailable » = hass-pronote n'a pas pu lire la donnée : ne jamais la
    // présenter comme une liste vide (« rien à faire »).
    const down = (suffixes) => {
      const found = suffixes.map((x) => states[p + x]).filter(Boolean);
      return found.length > 0 && found.every((x) => x.state === "unavailable");
    };
    const missing = {
      timetable: down(["today_s_timetable", "tomorrow_s_timetable", "next_day_s_timetable", "period_s_timetable"]),
      homework: down(["homework", "period_s_homework"]),
      grades: down(["grades"]),
      averages: down(["averages"]),
      life: down(["absences", "delays"]),
      menus: down(["menus"]),
      infos: down(["information_and_surveys"]),
      discussions: down(["discussions"]),
      evaluations: down(["evaluations"]),
    };

    return {
      missing,
      degraded: Object.keys(missing).some((k) => missing[k]),
      now,
      todayKey,
      name: child.name || "Élève",
      school: child.school || attributes("class").establishment || "",
      className: state("class") || attributes("class").class_name || "",
      period: current.name,
      byDay,
      days,
      focusDay,
      next,
      tests,
      homework,
      todo,
      periods: allPeriods,
      overall: current.overall !== null ? current.overall : previous ? previous.overall : null,
      overallLabel:
        current.overall === null && previous ? "Moyenne · " + previous.name : "Moyenne générale",
      delta: current.overall !== null && previous ? current.overall - previous.overall : null,
      previousName: previous ? previous.name : "",
      life: schoolLife(states, p),
      menus,
      infos,
      discussions,
      unreadInfos: infos.filter((i) => !i.read).length,
      unreadMessages:
        num(discussionAttr.unread_count) !== null
          ? num(discussionAttr.unread_count)
          : discussions.reduce((s, d) => s + d.unread, 0),
      evaluations,
      alarm: alarm && !isNaN(alarm.getTime()) && alarm > now ? alarm : null,
      server: state("server_status"),
      updated: updated ? new Date(updated) : null,
      empty: !Object.keys(states).some((id) => id.indexOf(p) === 0),
    };
  }

  /* ───────────────────────── Icônes (tracés originaux) ───────────────────────── */

  const ICONS = {
    home: "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10",
    week: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
    book: "M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10",
    chart: "M5 20v-8M12 20V5M19 20v-11",
    user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6",
    mail: "M4 6h16v12H4zM4 7l8 6 8-6",
    food: "M7 3v8M4 3v5a3 3 0 006 0V3M7 11v10M17 3c-2 2-3 5-3 9h4v9M17 3v9",
    clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l4 2",
    check: "M5 13l4 4 10-10",
    alert: "M12 4l9 16H3zM12 10v4M12 17v.5",
    arrow: "M9 6l6 6-6 6",
  };
  const icon = (name) =>
    '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>';

  /* ───────────────────────── Fragments de rendu ───────────────────────── */

  const emptyState = (title, text) =>
    '<div class="empty"><b>' + esc(title) + "</b>" + (text ? "<span>" + esc(text) + "</span>" : "") + "</div>";

  const unavailable = () =>
    emptyState("Données indisponibles", "Pronote n’a pas pu être lu. Nouvelle tentative automatique.");

  const panel = (id, ico, title, aside, body, extra) =>
    '<section class="panel ' + (extra || "") + '" data-panel="' + id + '"><header>' +
    '<span class="ph">' + icon(ico) + "</span><h2>" + esc(title) + "</h2>" +
    '<span class="aside">' + esc(aside) + "</span></header>" +
    '<div class="list" data-scroll="' + id + '">' + body + "</div></section>";

  function lessonRow(l, now, isNext) {
    const live = !l.canceled && now >= l.start && now < l.end;
    const past = now >= l.end;
    const tags = [];
    if (l.canceled) tags.push('<em class="tag bad">' + esc(l.status || "Annulé") + "</em>");
    else if (l.status) tags.push('<em class="tag warn">' + esc(l.status) + "</em>");
    if (live) tags.push('<em class="tag live">En cours</em>');
    else if (isNext) tags.push('<em class="tag accent">Prochain</em>');
    if (l.test) tags.push('<em class="tag warn">Contrôle</em>');
    if (l.detention) tags.push('<em class="tag bad">Retenue</em>');
    let progress = "";
    if (live) {
      const pct = Math.round(((now - l.start) / (l.end - l.start)) * 100);
      progress = '<div class="progress"><i style="width:' + pct + '%"></i></div>';
    }
    const meta = [l.teacher, l.room ? "Salle " + l.room : ""].filter(Boolean).join(" · ");
    return (
      '<div class="lesson' + (l.canceled ? " off" : "") + (past ? " past" : "") +
      (live ? " now" : "") + '"><div class="time"><b>' + esc(l.startTime) + "</b><span>" +
      esc(l.endTime) + '</span></div><i class="rail" style="background:' + l.color + '"></i>' +
      '<div class="body"><div class="title">' + esc(l.subject) + "</div>" +
      (tags.length ? '<div class="tags">' + tags.join("") + "</div>" : "") +
      (meta ? '<div class="meta">' + esc(meta) + "</div>" : "") +
      progress + "</div></div>"
    );
  }

  function dayLessons(lessons, model) {
    let out = "";
    let previousEnd = null;
    lessons.forEach((l) => {
      if (previousEnd) {
        const gap = Math.round((l.start - previousEnd) / 60000);
        if (gap >= 40) {
          const lunch = previousEnd.getHours() >= 11 && previousEnd.getHours() < 14;
          out += '<div class="gap"><span>' + (lunch ? "Pause déjeuner" : "Temps libre") + " · " +
            duration(gap) + "</span></div>";
        }
      }
      if (!previousEnd || l.end > previousEnd) previousEnd = l.end;
      out += lessonRow(l, model.now, l === model.next);
    });
    return out;
  }

  function dayPanel(model) {
    if (model.missing.timetable) return panel("day", "clock", "Ma journée", "", unavailable(), "p-day");
    if (!model.focusDay) {
      return panel("day", "clock", "Ma journée", "", emptyState("Aucun cours à venir", "Profitez bien !"), "p-day");
    }
    const lessons = model.byDay[model.focusDay];
    const active = lessons.filter((l) => !l.canceled);
    const range = active.length
      ? active[0].startTime + " – " + active[active.length - 1].endTime
      : "";
    let body = "";
    const diff = dayDiff(model.focusDay, model.todayKey);
    if (diff > 0) {
      body += '<div class="banner">' +
        (model.byDay[model.todayKey] ? "Journée terminée" : "Pas de cours aujourd’hui") +
        " · " + (diff === 1 ? "reprise demain" : "reprise dans " + diff + " jours") + "</div>";
    }
    body += dayLessons(lessons, model);
    return panel(
      "day", "clock",
      diff === 0 ? "Ma journée" : relDay(model.focusDay, model.todayKey),
      range, body, "p-day",
    );
  }

  function homeworkRow(h, model, full) {
    const late = h.date && h.date < model.todayKey && !h.done;
    const files = full
      ? h.files
          .map((f) => '<a data-key="' + esc(f.url) + '" href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">' + esc(f.name) + "</a>")
          .join("")
      : "";
    return (
      '<div class="hw' + (h.done ? " done" : "") + '"><i class="rail" style="background:' + h.color + '"></i>' +
      '<div class="body"><div class="title">' + esc(h.subject) +
      (late ? ' <em class="tag bad">En retard</em>' : "") +
      (h.done ? ' <em class="tag live">Fait</em>' : "") + "</div>" +
      (h.description ? '<div class="desc' + (full ? " full" : "") + '">' + esc(h.description) + "</div>" : "") +
      (files ? '<div class="files">' + files + "</div>" : "") + "</div></div>"
    );
  }

  function homeworkGrouped(list, model, full) {
    let out = "";
    let last = null;
    list.forEach((h) => {
      if (h.date !== last) {
        last = h.date;
        out += '<div class="sep">' + esc(h.date ? relDay(h.date, model.todayKey) : "Sans date") + "</div>";
      }
      out += homeworkRow(h, model, full);
    });
    return out;
  }

  function homeworkPanel(model, full) {
    if (model.missing.homework) return panel("homework", "book", "Devoirs", "", unavailable(), "p-hw");
    let body = "";
    if (model.tests.length) {
      body += model.tests
        .slice(0, full ? 5 : 2)
        .map(
          (l) =>
            '<div class="banner warn">Contrôle · ' + esc(l.subject) + " · " +
            esc(relDay(l.date, model.todayKey)) + " " + esc(l.startTime) + "</div>",
        )
        .join("");
    }
    const list = full ? model.homework : model.todo;
    body += list.length
      ? homeworkGrouped(list, model, full)
      : emptyState("Rien à faire", "Aucun devoir en attente.");
    return panel("homework", "book", "Devoirs", plural(model.todo.length, "à faire", "à faire"), body, "p-hw");
  }

  const gradeTone = (value, outOf) => {
    if (value === null) return "mute";
    const on20 = (value * 20) / outOf;
    return on20 >= 14 ? "good" : on20 >= 10 ? "ok" : "low";
  };

  function gradeRow(g) {
    const meta = [
      shortDate(g.date),
      g.coefficient !== null && g.coefficient !== 1 ? "coef. " + fmtNum(g.coefficient, g.coefficient % 1 ? 2 : 0) : "",
      g.classAverage !== null ? "classe " + fmtNum(g.classAverage) : "",
    ].filter(Boolean);
    const score =
      g.value === null
        ? '<span class="score mute"><b class="txt">' + esc(g.raw || "–") + "</b></span>"
        : '<span class="score ' + gradeTone(g.value, g.outOf) + (g.outOf === 20 ? " on20" : "") + '"><b>' + esc(g.raw.replace(".", ",")) +
          "</b><small>/" + fmtNum(g.outOf, g.outOf % 1 ? 1 : 0) + "</small></span>";
    return (
      '<div class="grade">' + score + '<div class="body"><div class="title">' + esc(g.subject) + "</div>" +
      '<div class="meta">' + esc(meta.join(" · ")) + "</div>" +
      (g.comment ? '<div class="desc">' + esc(g.comment) + "</div>" : "") + "</div></div>"
    );
  }

  const latestGrades = (model) => {
    for (let i = model.periods.length - 1; i >= 0; i--) {
      if (model.periods[i].grades.length) return model.periods[i];
    }
    return model.periods[model.periods.length - 1];
  };

  function gradesPanel(model, period) {
    if (model.missing.grades && period.id === "current") {
      return panel("grades", "chart", "Dernières notes", period.name, unavailable(), "p-grades");
    }
    const body = period.grades.length
      ? period.grades.map(gradeRow).join("")
      : emptyState("Pas encore de note", period.name);
    return panel("grades", "chart", "Dernières notes", period.name, body, "p-grades");
  }

  function averagesPanel(model, period) {
    const index = model.periods.indexOf(period);
    const before = index > 0 ? model.periods[index - 1] : null;
    const rows = period.averages
      .filter((a) => a.value !== null)
      .map((a) => {
        const old = before && before.averages.find((x) => x.subject === a.subject && x.value !== null);
        const delta = old ? a.value - old.value : null;
        const trend =
          delta === null
            ? ""
            : '<span class="trend ' + (delta >= 0.005 ? "up" : delta <= -0.005 ? "down" : "") + '">' +
              (delta >= 0.005 ? "▲ " : delta <= -0.005 ? "▼ " : "= ") + fmtNum(Math.abs(delta)) + "</span>";
        const pct = (v) => Math.max(0, Math.min(100, v * 5));
        return (
          '<div class="avg"><div class="line"><span class="title">' + esc(a.subject) + "</span>" + trend +
          "<b>" + fmtNum(a.value) + '</b></div><div class="bar"><i style="width:' + pct(a.value) +
          "%;background:" + a.color + '"></i>' +
          (a.classValue !== null ? '<u style="left:' + pct(a.classValue) + '%"></u>' : "") +
          "</div>" +
          (a.classValue !== null ? '<div class="meta">Classe ' + fmtNum(a.classValue) + "</div>" : "") +
          "</div>"
        );
      })
      .join("");
    return panel(
      "averages", "chart", "Moyennes par matière",
      period.overall !== null ? "Générale " + fmtNum(period.overall) : "",
      rows || (model.missing.averages ? unavailable() : emptyState("Pas de moyenne", period.name)), "p-avg",
    );
  }

  function periodsPanel(model, selected) {
    const columns = model.periods
      .map((p) => {
        const height = p.overall === null ? 0 : Math.max(4, Math.min(100, p.overall * 5));
        return (
          '<button class="col' + (p === selected ? " on" : "") + '" data-action="period" data-value="' + esc(p.id) +
          '"><b>' + fmtNum(p.overall) + '</b><span class="track"><i style="height:' + height +
          '%"></i></span><span>' + esc(p.name) + "</span></button>"
        );
      })
      .join("");
    return (
      '<section class="panel p-periods"><header><span class="ph">' + icon("chart") +
      '</span><h2>Évolution</h2><span class="aside">' + (selected.computed ? "moyenne calculée" : "") +
      '</span></header><div class="cols">' + columns + "</div></section>"
    );
  }

  function evaluationsPanel(model) {
    const tone = (level) => (/^A\+?$/i.test(level) ? "good" : /^B/i.test(level) ? "ok" : /^[CDE]/i.test(level) ? "low" : "mute");
    const body = model.evaluations
      .map(
        (e) =>
          '<div class="eval"><div class="title">' + esc(e.subject || e.name) + "</div>" +
          '<div class="meta">' + esc([shortDate(e.date), e.subject ? e.name : ""].filter(Boolean).join(" · ")) +
          '</div><div class="tags">' +
          e.acquisitions
            .map((a) => '<em class="tag ' + tone(a.level) + '" title="' + esc(a.name) + '">' + esc(a.level) + "</em>")
            .join("") +
          "</div></div>",
      )
      .join("");
    return panel("evals", "check", "Compétences", "", body || (model.missing.evaluations ? unavailable() : emptyState("Aucune évaluation")), "p-eval");
  }

  const MEALS = [
    ["first_meal", "Entrée"],
    ["main_meal", "Plat"],
    ["side_meal", "Accompagnement"],
    ["cheese", "Fromage"],
    ["dessert", "Dessert"],
    ["other_meal", "Autre"],
  ];
  const foodNames = (items) =>
    arr(items)
      .map((item) => {
        if (typeof item === "string") return item;
        const labels = arr(obj(item).labels)
          .map((l) => (typeof l === "string" ? l : obj(l).name))
          .filter(Boolean);
        const name = obj(item).name || "";
        return name && labels.length ? name + " (" + labels.join(", ") + ")" : name;
      })
      .filter(Boolean)
      .join(", ");

  function menuPanel(model, count) {
    const body = model.menus
      .slice(0, count)
      .map((m) => {
        const lines = MEALS.map((meal) => {
          const names = foodNames(m[meal[0]]);
          return names ? '<div class="meal"><span>' + meal[1] + "</span><b>" + esc(names) + "</b></div>" : "";
        }).join("");
        return (
          '<div class="sep">' + esc(relDay(dayKey(m.date), model.todayKey)) + (m.is_dinner ? " · dîner" : "") +
          "</div>" + (lines || '<div class="meta">Menu non détaillé</div>')
        );
      })
      .join("");
    return panel("menu", "food", "Cantine", "", body || (model.missing.menus ? unavailable() : emptyState("Pas de menu publié")), "p-menu");
  }

  function lifePanel(model) {
    if (model.missing.life) return panel("life", "user", "Vie scolaire", "", unavailable(), "p-life");
    const life = model.life;
    const stat = (value, label, tone) =>
      '<div class="stat ' + (tone || "") + '"><b>' + value + "</b><span>" + label + "</span></div>";
    let body =
      '<div class="stats">' +
      stat(life.absences, life.absences > 1 ? "absences" : "absence") +
      stat(life.delays, life.delays > 1 ? "retards" : "retard") +
      stat(life.unjustified, "non justifié" + (life.unjustified > 1 ? "s" : ""), life.unjustified ? "low" : "good") +
      stat(life.punishments, life.punishments > 1 ? "sanctions" : "sanction", life.punishments ? "ok" : "") +
      "</div>";
    body += life.events.length
      ? life.events
          .map((e) => {
            const tag =
              e.justified === null
                ? '<em class="tag warn">Sanction</em>'
                : e.justified
                  ? '<em class="tag live">Justifié</em>'
                  : '<em class="tag bad">Non justifié</em>';
            return (
              '<div class="event"><div class="body"><div class="title">' + esc(e.type) + " · " + esc(shortDate(e.date)) +
              '</div><div class="meta">' + esc([e.detail, e.reason].filter(Boolean).join(" · ")) + "</div></div>" +
              tag + "</div>"
            );
          })
          .join("")
      : emptyState("Rien à signaler", "Aucune absence, retard ni sanction.");
    return panel("life", "user", "Vie scolaire", "", body, "p-life");
  }

  function infoPanel(model) {
    const body = model.infos
      .map(
        (i) =>
          '<article class="msg' + (i.read ? "" : " unread") + '"><div class="title">' + esc(i.title) +
          (i.survey ? ' <em class="tag accent">Sondage</em>' : "") + "</div>" +
          '<div class="meta">' + esc([i.author, shortDate(i.date)].filter(Boolean).join(" · ")) + "</div>" +
          (i.content ? '<div class="desc full">' + esc(i.content) + "</div>" : "") + "</article>",
      )
      .join("");
    return panel(
      "infos", "mail", "Informations", plural(model.unreadInfos, "non lue"),
      body || (model.missing.infos ? unavailable() : emptyState("Aucune information récente")), "p-infos",
    );
  }

  function discussionPanel(model) {
    const body = model.discussions
      .map(
        (d) =>
          '<article class="msg' + (d.unread ? " unread" : "") + '"><div class="title">' + esc(d.subject) +
          (d.unread ? ' <em class="tag accent">' + d.unread + "</em>" : "") + "</div>" +
          '<div class="meta">' + esc(d.creator) + "</div>" +
          (d.excerpt ? '<div class="desc">' + esc(d.excerpt) + "</div>" : "") + "</article>",
      )
      .join("");
    return panel(
      "discussions", "mail", "Messagerie", plural(model.unreadMessages, "non lu"),
      body || (model.missing.discussions ? unavailable() : emptyState("Aucune discussion")), "p-disc",
    );
  }

  function weekView(model) {
    const days = model.days.slice(0, 5);
    if (!days.length) {
      return panel("week", "week", "Semaine", "", model.missing.timetable ? unavailable() : emptyState("Aucun cours publié"), "p-day");
    }
    return (
      '<div class="week">' +
      days
        .map((key) => {
          const lessons = model.byDay[key];
          const count = lessons.filter((l) => !l.canceled).length;
          const due = model.todo.filter((h) => h.date === key).length;
          const body =
            (due ? '<div class="banner">' + plural(due, "devoir") + " à rendre</div>" : "") +
            dayLessons(lessons, model);
          return panel("w" + key, "week", relDay(key, model.todayKey), String(count), body, "p-week");
        })
        .join("") +
      "</div>"
    );
  }

  function hero(model) {
    const next = model.next;
    let nextValue = "Aucun cours prévu";
    let nextSub = "";
    if (next) {
      const live = model.now >= next.start;
      const mins = Math.round(((live ? next.end : next.start) - model.now) / 60000);
      nextValue = next.subject;
      if (live) nextSub = "En cours · fin dans " + duration(mins);
      else if (next.date === model.todayKey) nextSub = "Dans " + duration(mins) + (next.room ? " · salle " + next.room : "");
      else nextSub = relDay(next.date, model.todayKey) + " · " + next.startTime;
    }
    const nextDue = model.todo.find((h) => h.date >= model.todayKey);
    const inbox = model.unreadInfos + model.unreadMessages;
    const alarm = model.alarm;
    const m = model.missing;
    const inboxDown = m.infos || m.discussions;
    const kpi = (view, ico, label, value, sub, tone) =>
      '<button class="kpi ' + (tone || "") + '" data-action="view" data-value="' + view + '">' +
      '<span class="label">' + icon(ico) + esc(label) + '</span><b>' + esc(value) + "</b><small>" + esc(sub) + "</small></button>";
    const delta =
      model.delta === null
        ? ""
        : '<span class="delta">' + (model.delta >= 0 ? "▲ " : "▼ ") + fmtNum(Math.abs(model.delta)) + " depuis " +
          esc(model.previousName) + "</span>";
    const ring = model.overall === null ? 0 : Math.max(0, Math.min(100, model.overall * 5));
    const meta = [model.className ? "Classe " + model.className : "", model.period, model.school].filter(Boolean);
    const hour = model.now.getHours();
    return (
      '<div class="hero"><div class="who"><span class="hello">' + (hour >= 18 || hour < 5 ? "Bonsoir" : "Bonjour") +
      " · " + esc(capitalize(frDate(model.todayKey, { weekday: "long", day: "numeric", month: "long" }))) +
      "</span><h1>" + esc(model.name) + "</h1><p>" + esc(meta.join(" · ")) + "</p></div>" +
      '<div class="gauge"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.915"/>' +
      '<circle class="val" cx="18" cy="18" r="15.915" style="stroke-dasharray:' + ring + ' 100"/></svg>' +
      "<div><b>" + fmtNum(model.overall) + "</b><span>/20</span></div></div>" +
      '<div class="gl"><span>' + esc(model.overallLabel) + "</span>" + delta + "</div>" +
      '<div class="kpis">' +
      kpi("week", "clock", "Prochain cours", m.timetable ? "—" : nextValue, m.timetable ? "Indisponible" : nextSub) +
      kpi("homework", "book", "Devoirs", m.homework ? "—" : plural(model.todo.length, "à faire", "à faire"),
        m.homework ? "Indisponible" : nextDue ? nextDue.subject + " · " + relDay(nextDue.date, model.todayKey) : "Tout est à jour") +
      kpi("messages", "mail", "À consulter", inbox ? plural(inbox, "nouveauté") : inboxDown ? "—" : "Rien de neuf",
        inboxDown ? "Indisponible" : plural(model.unreadMessages, "message") + " · " + plural(model.unreadInfos, "info"),
        inbox ? "hot" : "") +
      kpi("life", "user", "Vie scolaire",
        m.life ? "—" : model.life.unjustified ? plural(model.life.unjustified, "à justifier", "à justifier") : "En règle",
        m.life ? "Indisponible" : plural(model.life.absences, "absence") + " · " + plural(model.life.delays, "retard"),
        model.life.unjustified ? "hot" : "") +
      kpi("home", "clock", "Réveil", alarm ? hhmm(alarm) : "—",
        alarm ? relDay(dayKey(alarm), model.todayKey) : "Aucune alarme prévue") +
      "</div></div>"
    );
  }

  const VIEWS = [
    ["home", "home", "Accueil"],
    ["week", "week", "Semaine"],
    ["homework", "book", "Devoirs"],
    ["grades", "chart", "Notes"],
    ["life", "user", "Vie scolaire"],
    ["messages", "mail", "Messages"],
  ];

  function viewBody(view, model, periodId) {
    const period =
      model.periods.find((p) => p.id === periodId) || latestGrades(model);
    switch (view) {
      case "week":
        return weekView(model);
      case "homework":
        return '<div class="grid one">' + homeworkPanel(model, true) + "</div>";
      case "grades":
        return (
          '<div class="grid three">' + periodsPanel(model, period) + gradesPanel(model, period) +
          averagesPanel(model, period) + evaluationsPanel(model) + "</div>"
        );
      case "life":
        return '<div class="grid two">' + lifePanel(model) + menuPanel(model, 7) + "</div>";
      case "messages":
        return '<div class="grid two">' + infoPanel(model) + discussionPanel(model) + "</div>";
      default:
        return (
          '<div class="grid home">' + dayPanel(model) + homeworkPanel(model, false) +
          '<div class="stack">' + gradesPanel(model, latestGrades(model)) + menuPanel(model, 1) + "</div></div>"
        );
    }
  }

  function footer(model) {
    const labels = {
      operational: ["good", "Serveur Pronote accessible"],
      maintenance: ["ok", "Pronote en maintenance"],
      error: ["low", "Erreur du serveur Pronote"],
      unreachable: ["low", "Serveur Pronote injoignable"],
    };
    const server = labels[model.server] || ["mute", "État du serveur inconnu"];
    if (model.degraded) server[0] = "low";
    let sync = "Synchronisation inconnue";
    if (model.updated && !isNaN(model.updated.getTime())) {
      const mins = Math.max(0, Math.round((model.now - model.updated) / 60000));
      sync = mins < 1 ? "Synchronisé à l’instant" : mins < 1440 ? "Synchronisé il y a " + duration(mins)
        : "Synchronisé le " + shortDate(dayKey(model.updated));
    }
    return (
      '<footer><i class="dot ' + server[0] + '"></i>' + server[1] + " · " + sync +
      (model.degraded ? ' · <b class="low">Certaines données sont indisponibles</b>' : "") +
      '<span class="ver">v' + VERSION + "</span></footer>"
    );
  }

  function renderDashboard(options) {
    const model = options.model;
    const children = options.children;
    const switcher =
      children.length > 1
        ? '<div class="seg children">' +
          children
            .map(
              (c, i) =>
                '<button data-action="child" data-value="' + i + '" class="' + (i === options.childIndex ? "on" : "") +
                '"><span class="av">' + esc(String(c.name || "?").charAt(0).toUpperCase()) + "</span>" +
                esc(c.name) + "</button>",
            )
            .join("") +
          "</div>"
        : "";
    const tabs =
      '<nav class="seg views">' +
      VIEWS.map(
        (v) =>
          '<button data-action="view" data-value="' + v[0] + '" class="' + (options.view === v[0] ? "on" : "") + '">' +
          icon(v[1]) + "<span>" + v[2] + "</span></button>",
      ).join("") +
      "</nav>";
    const body = model.empty
      ? panel("empty", "alert", "Aucune donnée", "",
          emptyState(
            "Aucun capteur trouvé pour " + model.name,
            "Vérifiez le préfixe « " + (children[options.childIndex].prefix || "") + " » dans les options de l’intégration.",
          ), "")
      : viewBody(options.view, model, options.period);
    return '<div class="bar-top">' + switcher + tabs + "</div>" + hero(model) + '<main class="v-' + options.view + '">' + body + "</main>" + footer(model);
  }

  /* ───────────────────────── Styles ───────────────────────── */

  const CSS = `
:host{display:block;color:var(--primary-text-color,#1b1d2a);}
*{box-sizing:border-box;margin:0;padding:0;}
.root{width:100%;--accent:#5b5bd6;--surface:var(--card-background-color,#fff);--muted:var(--secondary-text-color,#676b7e);
  --line:var(--divider-color,rgba(127,127,150,.18));--soft:rgba(127,127,150,.10);
  --good:#0f9d63;--ok:#c67c0e;--low:#d9363e;
  font-family:var(--paper-font-body1_-_font-family,Roboto,"Segoe UI",sans-serif);font-size:14px;line-height:1.4;
  padding:1em;max-width:120em;margin:0 auto;}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent;}
button:focus{outline:3px solid var(--accent);outline-offset:2px;}
button:focus:not(.kbd){outline:none;}
.kbd-mode button:focus,.tv button:focus{outline:3px solid var(--accent);outline-offset:2px;}
.i{width:1.25em;height:1.25em;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}
.bar-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;margin-bottom:.35em;}
.seg{display:flex;background:var(--surface);border:1px solid var(--line);border-radius:1.2em;padding:.3em;margin-bottom:.65em;max-width:100%;overflow-x:auto;scrollbar-width:none;}
.seg::-webkit-scrollbar{display:none;}
.seg button{display:flex;align-items:center;white-space:nowrap;padding:.6em .95em;border-radius:.95em;font-weight:600;color:var(--muted);}
.seg button .i{margin-right:.45em;}
.seg button.on{background:var(--accent);color:#fff;}
.av{display:inline-flex;align-items:center;justify-content:center;width:1.7em;height:1.7em;margin-right:.55em;border-radius:50%;background:var(--soft);font-weight:800;}
.on .av{background:rgba(255,255,255,.22);}
.hero{display:grid;grid-template-columns:1fr auto auto;grid-column-gap:1.1em;align-items:center;
  color:#fff;border-radius:1.8em;padding:1.5em;margin-bottom:1em;
  background-color:#171a33;background-image:linear-gradient(120deg,rgba(23,26,51,1) 20%,rgba(23,26,51,.25) 100%),linear-gradient(var(--accent),var(--accent));
  box-shadow:0 1em 2.4em -1.2em rgba(23,26,51,.65);}
.who{min-width:0;}
.hello{font-size:.8em;letter-spacing:.09em;text-transform:uppercase;opacity:.75;font-weight:700;}
h1{font-size:2.6em;line-height:1.1;letter-spacing:-.03em;font-weight:800;margin:.1em 0;}
.who p{opacity:.75;}
.gauge{position:relative;width:7.4em;height:7.4em;}
.gauge svg{width:100%;height:100%;transform:rotate(-90deg);}
.gauge circle{fill:none;stroke:rgba(255,255,255,.14);stroke-width:2.6;}
.gauge circle.val{stroke:#fff;stroke-linecap:round;}
.gauge div{position:absolute;left:0;right:0;top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;}
.gauge b{font-size:1.75em;line-height:1;letter-spacing:-.03em;}
.gauge span{font-size:.75em;opacity:.65;}
.gl{display:flex;flex-direction:column;font-weight:700;max-width:13em;}
.delta{font-weight:500;font-size:.85em;opacity:.75;margin-top:.3em;}
.kpis{grid-column:1/-1;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-gap:.7em;margin-top:1.2em;}
.kpi{display:block;min-width:0;text-align:left;color:#fff;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.14);border-radius:1.15em;padding:.85em 1em;}
.kpi:hover{background:rgba(255,255,255,.16);}
.kpi.hot{border-color:#ffb84d;background:rgba(255,184,77,.16);}
.label{display:flex;align-items:center;font-size:.78em;text-transform:uppercase;letter-spacing:.07em;font-weight:700;opacity:.72;}
.label .i{margin-right:.4em;}
.kpi b,.kpi small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}
.kpi b{font-size:1.15em;margin-top:.35em;}
.kpi small{font-size:.85em;opacity:.7;}
.grid{display:grid;grid-gap:1em;grid-template-columns:minmax(0,1fr);align-items:start;}
.stack{display:grid;grid-gap:1em;grid-template-columns:minmax(0,1fr);min-width:0;}
.wide .grid.home{grid-template-columns:repeat(3,minmax(0,1fr));}
.wide .grid.two,.medium .grid.two,.medium .grid.home{grid-template-columns:repeat(2,minmax(0,1fr));}
.wide .grid.three{grid-template-columns:repeat(3,minmax(0,1fr));}
.medium .grid.three{grid-template-columns:repeat(2,minmax(0,1fr));}
.p-periods{grid-column:1/-1;}
.grid.one{max-width:56em;margin:0 auto;}
.week{display:grid;grid-gap:1em;grid-template-columns:minmax(0,1fr);align-items:start;}
.medium .week{grid-template-columns:repeat(2,minmax(0,1fr));}
.wide .week{grid-template-columns:repeat(5,minmax(0,1fr));grid-gap:.7em;}
.wide .week .panel{padding:.9em .7em;}
.wide .week .time{width:3.1em;}
.wide .week .ph{display:none;}
.panel{min-width:0;background:var(--surface);border:1px solid var(--line);border-radius:1.5em;padding:1.1em;box-shadow:0 .6em 1.8em -1.4em rgba(20,22,50,.45);}
.panel>header{display:flex;align-items:center;margin-bottom:.8em;}
.ph{display:flex;align-items:center;justify-content:center;width:2.3em;height:2.3em;border-radius:.75em;margin-right:.7em;background:var(--soft);color:var(--accent);flex:none;}
h2{flex:1;min-width:0;font-size:1.1em;font-weight:750;letter-spacing:-.01em;}
.aside{font-size:.85em;color:var(--muted);margin-left:.6em;text-align:right;}
.body{flex:1;min-width:0;}
.title{font-weight:650;overflow-wrap:break-word;word-wrap:break-word;}
.meta{font-size:.87em;color:var(--muted);}
.desc{font-size:.9em;color:var(--muted);margin-top:.2em;overflow-wrap:break-word;word-wrap:break-word;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.desc.full{display:block;}
.files a{display:inline-block;margin:.35em .6em 0 0;color:var(--accent);font-size:.85em;font-weight:600;}
.lesson,.hw,.grade,.event{display:flex;padding:.7em 0;border-top:1px solid var(--line);}
.list>.lesson:first-child,.list>.hw:first-child,.list>.grade:first-child{border-top:0;}
.time{width:3.6em;flex:none;font-variant-numeric:tabular-nums;}
.time b{display:block;}
.time span{display:block;font-size:.82em;color:var(--muted);}
.rail{width:.3em;flex:none;border-radius:1em;margin-right:.8em;}
.lesson.past{opacity:.45;}
.lesson.off .title,.lesson.off .time{text-decoration:line-through;opacity:.55;}
.lesson.now{background:var(--soft);border-radius:1em;border-top-color:transparent;padding:.7em .6em;margin:0 -.6em;}
.progress,.bar{position:relative;height:.45em;border-radius:1em;background:var(--soft);margin-top:.45em;}
.progress i,.bar i{display:block;height:100%;border-radius:1em;background:var(--accent);}
.bar u{position:absolute;top:-.2em;width:.18em;height:.85em;border-radius:1em;background:var(--primary-text-color,#1b1d2a);opacity:.65;}
.gap{text-align:center;font-size:.8em;color:var(--muted);padding:.35em;border-top:1px dashed var(--line);}
.tags{display:flex;flex-wrap:wrap;}
.tag{display:inline-block;font-style:normal;font-size:.74em;font-weight:750;padding:.15em .65em;margin:.3em .35em 0 0;border-radius:2em;background:var(--soft);white-space:nowrap;}
.title>.tag{margin-top:0;}
.event>.tag{align-self:center;margin:0 0 0 .6em;}
.tag.accent{background:var(--accent);color:#fff;}
.tag.live,.tag.good{background:rgba(15,157,99,.16);color:var(--good);}
.tag.warn,.tag.ok{background:rgba(198,124,14,.17);color:var(--ok);}
.tag.bad,.tag.low{background:rgba(217,54,62,.15);color:var(--low);}
.sep{font-size:.78em;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);padding:.9em 0 .25em;}
.sep:first-child{padding-top:0;}
.hw{border-top:0;padding:.45em 0;}
.hw.done{opacity:.55;}
.banner{border-radius:.85em;padding:.55em .8em;margin-bottom:.5em;font-weight:600;font-size:.9em;background:var(--soft);}
.banner.warn{background:rgba(198,124,14,.16);color:var(--ok);}
.score{display:flex;flex-direction:column;align-items:center;justify-content:center;width:3.7em;min-height:3.4em;flex:none;border-radius:1em;margin-right:.8em;background:var(--soft);align-self:flex-start;}
.score b{font-size:1.2em;line-height:1.1;}
.score b.txt{font-size:.72em;overflow-wrap:break-word;word-break:break-word;text-align:center;}
.score small{font-size:.72em;opacity:.75;}
.good{color:var(--good);}.ok{color:var(--ok);}.low{color:var(--low);}
.score.good{background:rgba(15,157,99,.14);}.score.ok{background:rgba(198,124,14,.15);}.score.low{background:rgba(217,54,62,.13);}
.avg{padding:.55em 0;}
.avg .line{display:flex;align-items:baseline;}
.avg .title{flex:1;min-width:0;}
.avg b{margin-left:.6em;font-variant-numeric:tabular-nums;}
.trend{font-size:.78em;color:var(--muted);margin-left:.5em;white-space:nowrap;}
.trend.up{color:var(--good);}.trend.down{color:var(--low);}
.cols{display:flex;justify-content:space-around;align-items:flex-end;}
.col{display:flex;flex-direction:column;align-items:center;flex:1;padding:.5em;border-radius:1em;font-size:.95em;}
.col.on{background:var(--soft);}
.track{display:flex;align-items:flex-end;width:2.6em;height:6em;margin:.4em 0;border-radius:.7em;background:var(--soft);overflow:hidden;}
.track i{display:block;width:100%;background:var(--accent);}
.eval,.msg{padding:.7em 0;border-top:1px solid var(--line);}
.list>.eval:first-child,.list>.msg:first-child{border-top:0;}
.msg.unread .title:before{content:"";display:inline-block;width:.55em;height:.55em;margin-right:.45em;border-radius:50%;background:var(--accent);}
.meal{display:flex;padding:.25em 0;}
.meal span{width:8.5em;flex:none;color:var(--muted);font-size:.87em;}
.meal b{flex:1;min-width:0;font-weight:600;}
.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-gap:.5em;margin-bottom:.8em;}
.stat{text-align:center;background:var(--soft);border-radius:1em;padding:.6em .2em;}
.stat b{display:block;font-size:1.6em;}
.stat span{font-size:.76em;color:var(--muted);}
.empty{text-align:center;padding:1.6em .5em;}
.empty b{display:block;}
.empty span{font-size:.9em;color:var(--muted);}
.more{display:none;text-align:center;font-size:.85em;font-weight:700;color:var(--accent);padding-top:.4em;}
footer{display:flex;align-items:center;font-size:.82em;color:var(--muted);padding:.9em .4em 0;}
.ver{margin-left:auto;opacity:.7;}
.dot{width:.65em;height:.65em;border-radius:50%;margin-right:.55em;background:#9a9db0;}
.dot.good{background:var(--good);}.dot.ok{background:var(--ok);}.dot.low{background:var(--low);}

/* Largeur moyenne (tablette, petite fenêtre) */
.medium .kpis{grid-template-columns:repeat(3,minmax(0,1fr));}

/* Téléphone */
.phone{padding:.6em;}
.phone .bar-top{display:block;}
.phone .seg.children button{flex:1;justify-content:center;}
.phone .seg.views button{flex:1;flex-direction:column;padding:.45em .3em;font-size:.76em;}
.phone .seg.views button .i{margin:0 0 .2em;width:1.6em;height:1.6em;}
.phone .seg.views button span{white-space:nowrap;}
.phone .hero{grid-template-columns:minmax(0,1fr) auto;padding:1.2em;border-radius:1.5em;}
.phone h1{font-size:2.1em;}
.phone .gauge{width:6em;height:6em;}
.phone .gl{grid-column:1/-1;flex-direction:row;justify-content:space-between;max-width:none;margin-top:.6em;font-size:.9em;}
.phone .kpis{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:.8em;}
.phone .kpi:first-child{grid-column:1/-1;}

/* TV : tout tient à l'écran, sans défilement sur l'accueil */
.tv{max-width:none;display:flex;flex-direction:column;}
.tv.fit{overflow:hidden;}
.tv .panel:focus{outline:3px solid var(--accent);outline-offset:2px;}
.tv .bar-top{flex:none;flex-wrap:nowrap;}
.tv{padding:.7em 1em;}
.tv .seg{margin-bottom:.5em;}
.tv .seg button{padding:.35em .85em;}
.tv .hero{flex:none;grid-template-columns:15.5em auto minmax(0,1fr);padding:.8em 1.1em;margin-bottom:.7em;border-radius:1.4em;}
.tv .hello{font-size:.68em;}
.tv h1{font-size:2em;}
.tv .who p{font-size:.8em;}
.tv .gauge{width:5em;height:5em;}
.tv.narrow .hero{grid-template-columns:minmax(0,1fr) auto;}
.tv.narrow .kpis{grid-column:1/-1;margin-top:.5em;}
.tv.narrow .seg button{padding:.35em .55em;}
.tv.narrow .seg button .i{display:none;}
.tv .gauge b{font-size:1.25em;}
.tv .gl{display:none;}
.tv .kpis{grid-column:auto;margin-top:0;grid-gap:.45em;}
.tv .kpi{padding:.5em .65em;}
.tv .label{font-size:.66em;letter-spacing:.04em;}
.tv .label .i{display:none;}
.tv .kpi b{font-size:1em;}
.tv .kpi small{font-size:.74em;}
.tv .panel{padding:.75em .9em;border-radius:1.2em;}
.tv .panel>header{margin-bottom:.4em;}
.tv .ph{width:1.9em;height:1.9em;}
.tv .gap,.tv .grid.home .lesson.past,.tv .grid.home .p-grades .desc{display:none;}
.tv .grid.home .time{width:3.3em;}
.tv .grid.home .banner{padding:.3em .65em;margin-bottom:.3em;font-size:.82em;}
.tv .grid.home .sep{padding:.45em 0 .1em;}
.tv .grid.home .hw{padding:.25em 0;}
.tv .grid.home .desc{-webkit-line-clamp:1;}
.tv .grid.home .grade{padding:.35em 0;}
.tv .grid.home .score{width:3.2em;min-height:2.6em;}
.tv .grid.home .score.on20 small{display:none;}
.tv .grid.home .meal{padding:.1em 0;}
.tv main{flex:1 0 auto;min-height:0;}
.tv.fit main{flex:1 1 0;}
.tv.fit main.v-home{overflow:hidden;}
.tv.fit .grid.home{height:100%;align-items:stretch;grid-template-rows:minmax(0,1fr);}
.tv.fit .grid.home>.panel,.tv.fit .grid.home>.stack>.panel{display:flex;flex-direction:column;min-height:0;overflow:hidden;}
.tv.fit .grid.home>.stack{min-height:0;grid-template-rows:minmax(0,3fr) minmax(0,2fr);}
.tv.fit .grid.home .panel>header{flex:none;}
.tv.fit .grid.home .list{flex:1 1 0;min-height:0;overflow:hidden;}
.tv.fit .grid.home .panel>.more.show{display:block;flex:none;}
.tv.fit .grid.home .lesson{padding-top:.3em;padding-bottom:.3em;line-height:1.25;}
.tv.fit .grid.home .lesson .tags{float:right;}
.tv.fit .grid.home .lesson .tag{margin-top:0;}
.tv footer{flex:none;padding-top:.35em;font-size:.72em;}
`;

  /* ───────────────────────── Carte ───────────────────────── */

  const TV_UA = /SmartTV|SMART-TV|Tizen|Web0S|webOS|BRAVIA|Android TV|GoogleTV|HbbTV|NetCast|VIDAA|AFT[A-Z]|CrKey/i;

  function defineCard(registry) {
    if (registry.get(CARD_TAG)) return;

    class PronoteDashboardCard extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: "open" });
        this.shadowRoot.innerHTML = "<style>" + CSS + '</style><div class="root"></div>';
        this._root = this.shadowRoot.querySelector(".root");
        this._config = {};
        this._view = "home";
        this._period = null;
        this._child = null;
        this._pausedUntil = 0;
        this._lastRotation = Date.now();
        this._signature = null;
        this._root.addEventListener("click", (event) => this._onClick(event));
        this._root.addEventListener("keydown", (event) => this._onKey(event));
        this._onResize = () => this._layout();
      }

      setConfig(config) {
        this._config = config || {};
        if (this._config.view) this._view = this._config.view;
      }

      set hass(hass) {
        this._hass = hass;
        if (this._renderedHass !== hass) this._update(false);
      }

      get hass() {
        return this._hass;
      }

      getCardSize() {
        return 12;
      }

      getGridOptions() {
        return { columns: "full" };
      }

      connectedCallback() {
        window.addEventListener("resize", this._onResize);
        if (window.ResizeObserver && !this._observer) {
          this._observer = new window.ResizeObserver(() => this._layout());
          this._observer.observe(this);
        }
        this._timer = setInterval(() => this._tick(), 5000);
        this._minute = null;
        this._update(true);
      }

      disconnectedCallback() {
        window.removeEventListener("resize", this._onResize);
        if (this._observer) this._observer.disconnect();
        this._observer = null;
        clearInterval(this._timer);
      }

      _isTv() {
        if (typeof this._config.tv === "boolean") return this._config.tv;
        const query = String((window.location && window.location.search) || "");
        if (/[?&]tv=0\b/.test(query)) return false;
        if (/[?&]tv(=1)?(&|$)/.test(query)) return true;
        return TV_UA.test((window.navigator && window.navigator.userAgent) || "");
      }

      _children(config) {
        const pinned = this._config.child;
        if (!pinned) return config.children;
        return config.children.filter((c) => c.slug === pinned || c.name === pinned);
      }

      _childIndex(children, config) {
        if (this._child !== null && children[this._child]) return this._child;
        const selected = obj(this._hass.states[config.selectEntityId]).state;
        const index = children.findIndex((c) => c.name === selected);
        return index < 0 ? 0 : index;
      }

      _tick() {
        if (!this._hass) return;
        const now = Date.now();
        const rotate = this._config.rotate !== undefined ? Number(this._config.rotate) : this._isTv() ? 30 : 0;
        if (rotate > 0 && now > this._pausedUntil && now - this._lastRotation >= rotate * 1000) {
          const config = findConfig(this._hass.states);
          const children = this._children(config);
          this._lastRotation = now;
          if (children.length > 1) {
            this._child = (this._childIndex(children, config) + 1) % children.length;
            this._period = null;
            this._view = "home";
            this._update(true);
            return;
          }
        }
        if (Math.floor(now / 60000) !== this._minute) this._update(true);
      }

      /* Navigation aux flèches de la télécommande (mode TV uniquement). */
      _onKey(event) {
        this._root.classList.add("kbd-mode");
        this._pausedUntil = Date.now() + 120000;
        const direction = { 37: "left", 38: "up", 39: "right", 40: "down" }[event.keyCode];
        if (!direction || !this._root.classList.contains("tv")) return;
        const current = this.shadowRoot.activeElement;
        if (!current) return;
        const from = current.getBoundingClientRect();
        const vertical = direction === "up" || direction === "down";
        const sign = direction === "down" || direction === "right" ? 1 : -1;

        // Panneau plus grand que l'écran : on fait d'abord défiler la page.
        if (vertical && (sign > 0 ? from.bottom > window.innerHeight + 1 : from.top < -1)) {
          this._scroller().scrollTop += sign * window.innerHeight * 0.5;
          event.preventDefault();
          return;
        }
        let best = null;
        let bestScore = Infinity;
        this._root.querySelectorAll("button, a[href], .panel[tabindex]").forEach((el) => {
          if (el === current) return;
          const to = el.getBoundingClientRect();
          if (!to.width || !to.height) return;
          const dx = to.left + to.width / 2 - (from.left + from.width / 2);
          const dy = to.top + to.height / 2 - (from.top + from.height / 2);
          const ahead = vertical
            ? sign > 0 ? to.top >= from.bottom - 2 : to.bottom <= from.top + 2
            : sign > 0 ? to.left >= from.right - 2 : to.right <= from.left + 2;
          if (!ahead) return;
          const score = vertical ? Math.abs(dy) + Math.abs(dx) * 0.3 : Math.abs(dx) + Math.abs(dy) * 3;
          if (score < bestScore) {
            best = el;
            bestScore = score;
          }
        });
        if (best) {
          best.focus();
          if (best.scrollIntoView) best.scrollIntoView({ block: "nearest" });
          event.preventDefault();
        }
      }

      /* Élément qui défile réellement (HA peut utiliser un conteneur interne). */
      _scroller() {
        let node = this;
        while (node) {
          if (node.nodeType === 1 && node.scrollHeight > node.clientHeight + 1) {
            if (/auto|scroll/.test(window.getComputedStyle(node).overflowY)) return node;
          }
          node = node.assignedSlot || node.parentNode || node.host;
        }
        return document.scrollingElement || document.documentElement;
      }

      _onClick(event) {
        const button = event.target && event.target.closest ? event.target.closest("[data-action]") : null;
        if (!button) return;
        const action = button.getAttribute("data-action");
        const value = button.getAttribute("data-value");
        this._pausedUntil = Date.now() + 120000;
        if (action === "view") this._view = value;
        else if (action === "period") this._period = value;
        else if (action === "child") {
          const config = findConfig(this._hass.states);
          const child = this._children(config)[Number(value)];
          this._child = Number(value);
          this._period = null;
          // Mémorise le choix côté Home Assistant (conservé après redémarrage).
          if (child && this._hass.callService && !this._config.child) {
            this._hass.callService("select", "select_option", {
              entity_id: config.selectEntityId,
              option: child.name,
            });
          }
        }
        this._update(true);
        const again = this._root.querySelector('[data-action="' + action + '"][data-value="' + value + '"]');
        if (again) again.focus();
      }

      /* Ne re-dessine que si une entité utile a changé. */
      _changed(config, children) {
        const states = this._hass.states;
        const prefixes = children.map((c) => c.prefix).filter(Boolean);
        const ids = Object.keys(states).filter(
          (id) =>
            id === config.entityId ||
            id === config.selectEntityId ||
            prefixes.some((p) => id.indexOf(p) === 0),
        );
        const refs = ids.map((id) => states[id]);
        const previous = this._signature;
        this._signature = refs;
        return !previous || previous.length !== refs.length || refs.some((r, i) => r !== previous[i]);
      }

      _update(force) {
        if (!this._hass) return;
        this._renderedHass = this._hass;
        const config = findConfig(this._hass.states);
        const children = this._children(config);
        const selected = obj(this._hass.states[config.selectEntityId]).state;
        // Un changement fait depuis un autre écran reprend la main.
        if (this._selected !== undefined && selected !== this._selected) this._child = null;
        this._selected = selected;
        if (!this._changed(config, children) && !force) return;
        const now = new Date();
        this._minute = Math.floor(now.getTime() / 60000);

        if (!children.length) {
          this._root.innerHTML = panel(
            "setup", "alert", "Configuration Pronote", "",
            emptyState(
              config.found ? "Aucun enfant configuré" : "Capteur de configuration introuvable",
              "Paramètres → Appareils et services → Pronote Dashboard → Configurer.",
            ), "",
          );
          return;
        }

        const index = this._childIndex(children, config);
        const model = buildModel(this._hass.states, children[index], now);
        const scroll = {};
        // Le défilement n'est repris que pour le même enfant et la même vue.
        const scrollKey = index + "/" + this._view;
        if (scrollKey === this._scrollKey) this._root.querySelectorAll("[data-scroll]").forEach((el) => {
          scroll[el.getAttribute("data-scroll")] = el.scrollTop;
        });
        const active = this.shadowRoot.activeElement;
        this._scrollKey = scrollKey;
        const link = active && active.getAttribute("data-key");
        const section = active && active.getAttribute("data-panel");
        const focus = active && active.getAttribute("data-action")
          ? '[data-action="' + active.getAttribute("data-action") + '"][data-value="' + active.getAttribute("data-value") + '"]'
          : null;

        this._root.style.setProperty("--accent", ACCENTS[index % ACCENTS.length]);
        this._root.innerHTML = renderDashboard({
          model, children, childIndex: index, view: this._view, period: this._period,
        });
        this._root.querySelectorAll("[data-scroll]").forEach((el) => {
          el.scrollTop = scroll[el.getAttribute("data-scroll")] || 0;
        });
        this._layout();
        let target = focus ? this._root.querySelector(focus) : null;
        if (link) {
          target = Array.prototype.find.call(this._root.querySelectorAll("a[data-key]"), (a) => a.getAttribute("data-key") === link);
        }
        if (section) target = this._root.querySelector('[data-panel="' + section + '"]');
        // Sur TV, un premier focus est nécessaire pour que les flèches fonctionnent.
        const tv = this._root.classList.contains("tv");
        if (!target && tv && this.isConnected && !this._focused && document.activeElement === document.body) {
          target = this._root.querySelector("nav button.on");
        }
        if (target) {
          this._focused = true;
          target.focus();
        }
      }

      /* Choisit la mise en page selon la largeur réelle de la carte. */
      _layout() {
        const width = this.offsetWidth || window.innerWidth || 1024;
        // Un mode TV demandé explicitement reste actif même avec la barre latérale.
        const query = String((window.location && window.location.search) || "");
        const forced = this._config.tv === true || /[?&]tv(=1)?(&|$)/.test(query);
        const tv = this._isTv() && (forced || window.innerWidth >= 800);
        const root = this._root;
        const fit = tv && this._view === "home";
        root.classList.toggle("tv", tv);
        root.classList.toggle("narrow", tv && width < 900);
        root.classList.toggle("fit", fit);
        root.classList.toggle("wide", tv || width >= 1100);
        root.classList.toggle("medium", !tv && width >= 700 && width < 1100);
        root.classList.toggle("phone", !tv && width < 700);
        root.style.fontSize = tv ? Math.max(12, Math.min(34, Math.min(width / 80, window.innerHeight / 45))) + "px" : "";
        if (tv) {
          const top = Math.max(0, this.getBoundingClientRect().top);
          root.style.height = fit ? window.innerHeight - top + "px" : "";
          root.style.minHeight = window.innerHeight - top + "px";
        } else {
          root.style.height = "";
          root.style.minHeight = "";
        }
        root.querySelectorAll("[data-panel]").forEach((el) => {
          if (tv) el.setAttribute("tabindex", "0");
          else el.removeAttribute("tabindex");
        });
        if (fit) this._trim();
      }

      /* Sur TV : masque proprement ce qui dépasse et annonce le nombre restant. */
      _trim() {
        // Deux passes : le « + N autres » modifie la hauteur disponible.
        this._trimPass();
        this._trimPass();
      }

      _trimPass() {
        this._root.querySelectorAll(".grid.home .list").forEach((list) => {
          let more = list.parentNode.querySelector(".more");
          if (!more) {
            more = document.createElement("div");
            more.className = "more";
            list.parentNode.appendChild(more);
          }
          const items = Array.prototype.slice.call(list.children);
          items.forEach((el) => (el.style.display = ""));
          more.classList.remove("show");
          if (list.scrollHeight <= list.clientHeight + 1) return;
          more.classList.add("show");
          let hidden = 0;
          for (let i = items.length - 1; i > 0 && list.scrollHeight > list.clientHeight + 1; i--) {
            if (/\b(lesson|hw|grade|meal)\b/.test(items[i].className)) hidden++;
            items[i].style.display = "none";
          }
          for (let i = items.length - 1; i > 0; i--) {
            if (items[i].style.display === "none") continue;
            if (!/\b(sep|gap)\b/.test(items[i].className)) break;
            items[i].style.display = "none";
          }
          more.textContent = hidden ? "+ " + plural(hidden, "autre") : "…";
        });
      }
    }

    registry.define(CARD_TAG, PronoteDashboardCard);
  }

  /* ───────────────────────── Stratégie ───────────────────────── */

  function defineStrategy(registry) {
    if (registry.get(STRATEGY_TAG)) return;

    // Une classe neuve à chaque définition : HA peut remplacer le registre.
    class PronoteDashboardStrategy extends HTMLElement {
      static async generate(config) {
        const card = { type: "custom:" + CARD_TAG };
        const options = obj(config);
        ["tv", "rotate", "child"].forEach((key) => {
          if (options[key] !== undefined) card[key] = options[key];
        });
        return {
          title: "Pronote",
          views: [{ title: "Pronote", path: "pronote", icon: "mdi:school", type: "panel", cards: [card] }],
        };
      }
    }

    registry.define(STRATEGY_TAG, PronoteDashboardStrategy);
  }

  function register() {
    try {
      defineCard(window.customElements);
      defineStrategy(window.customElements);
    } catch (error) {
      console.warn("Pronote Dashboard : enregistrement différé", error);
    }
  }

  register();

  /* Le frontend peut installer un registre « scoped » après le chargement de ce
   * module : on se réenregistre dans le nouveau registre pendant 60 s. */
  let tries = 0;
  const interval = setInterval(() => {
    register();
    if (++tries >= 600) clearInterval(interval);
  }, 100);

  window.customStrategies = window.customStrategies || [];
  if (!window.customStrategies.some((s) => s.type === "pronote")) {
    window.customStrategies.push({
      type: "pronote",
      strategyType: "dashboard",
      name: "Pronote Dashboard",
      description: "Dashboard scolaire multi-enfants.",
      documentationURL: "https://github.com/MX10-AC2N/ha-pronote-dashboard",
    });
  }
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === CARD_TAG)) {
    window.customCards.push({
      type: CARD_TAG,
      name: "Pronote Dashboard",
      description: "Tableau de bord scolaire (PC, mobile, TV).",
    });
  }

  window.PronoteDashboard = { version: VERSION, buildModel, findConfig, renderDashboard };
})();
