/* Vérifie la stratégie, la carte et le modèle de données sans navigateur. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const file = path.join(
  __dirname,
  "../custom_components/pronote_dashboard/www/pronote-dashboard-strategy.js",
);

const registry = new Map();
global.HTMLElement = class {};
global.window = {};
global.customElements = window.customElements = {
  get: (name) => registry.get(name),
  define: (name, value) => registry.set(name, value),
};
global.setInterval = () => 0;
global.clearInterval = () => {};

require(file);

const Strategy = registry.get("ll-strategy-dashboard-pronote");
assert.ok(Strategy, "La stratégie n'est pas enregistrée");
assert.ok(registry.get("pronote-dashboard-card"), "La carte n'est pas enregistrée");
assert.ok(
  window.customStrategies.some((s) => s.type === "pronote" && s.strategyType === "dashboard"),
);
const { buildModel, findConfig, renderDashboard } = window.PronoteDashboard;

/* Compatibilité navigateurs de TV. */
const source = fs.readFileSync(file, "utf8");
const code = source.replace(/\/\*[\s\S]*?\*\//g, "");
assert.doesNotMatch(code, /\?\.[A-Za-z_$([]/, "chaînage optionnel interdit");
assert.doesNotMatch(code, /\?\?/, "opérateur ?? interdit");
assert.doesNotMatch(code, /[{,]\s*\.\.\.[A-Za-z_]/, "décomposition d'objet interdite");
assert.doesNotMatch(code, /(^|[;{\s])gap\s*:/m, "utiliser grid-gap ou des marges, pas gap");
assert.doesNotMatch(code, /(?<![.\w-])(clamp|min|max)\(\d/, "fonctions CSS non prises en charge");

const now = new Date(2027, 0, 4, 9, 45); // lundi, pendant le 2e cours
const lesson = (day, start, end, name, extra) =>
  Object.assign(
    {
      start_at: `${day}T${start}:00`,
      end_at: `${day}T${end}:00`,
      start_time: start,
      end_time: end,
      lesson: name,
      canceled: false,
    },
    extra,
  );
const p = "sensor.pronote_lea_";
const e = (state, attributes) => ({ state: String(state), attributes: attributes || {} });
const states = {
  "sensor.pronote_dashboard_configuration_2": e("ok", {
    select_entity_id: "select.pronote_dashboard_enfant_2",
    children: [
      { name: "Léa", slug: "lea", prefix: p, school: "École" },
      { name: "Max", slug: "max", prefix: "sensor.pronote_max_" },
    ],
  }),
  "select.pronote_dashboard_enfant_2": e("Léa"),
  [p + "today_s_timetable"]: e(3, {
    lessons: [
      lesson("2027-01-04", "08:30", "09:25", "Maths"),
      lesson("2027-01-04", "09:30", "10:25", "Français <script>", { test: true }),
      lesson("2027-01-04", "10:30", "11:25", "SVT", { canceled: true }),
    ],
    updated_at: now.toISOString(),
  }),
  [p + "homework"]: e(2, {
    homework: [
      { date: "2027-01-05", subject: "Histoire", description: "Leçon", done: false, files: [{ name: "x", url: "javascript:alert(1)" }] },
      { date: "2027-01-03", subject: "Anglais", description: "Oublié", done: false },
    ],
  }),
  [p + "period_s_homework"]: e(1, {
    homework: [{ date: "2027-01-05", subject: "Histoire", description: "Leçon", done: false }],
  }),
  [p + "current_period"]: e("Trimestre 2"),
  [p + "grades"]: e(2, {
    grades: [
      { date: "2026-12-10", subject: "Maths", grade: "8", out_of: "10" },
      { date: "2026-12-12", subject: "SVT", grade: "Absent", out_of: "20" },
    ],
  }),
  [p + "averages"]: e(1, { averages: [{ subject: "Maths", average: "16,0", class: "12,0", out_of: "20" }] }),
  [p + "averages_trimestre_1"]: e(1, { averages: [{ subject: "Maths", average: "14,0", out_of: "20" }] }),
  [p + "overall_average"]: e("15.5"),
  [p + "overall_average_trimestre_1"]: e("14.0"),
  [p + "absences"]: e(1, {
    absences: [{ from: "2026-12-01T08:00:00", to: "2026-12-01T10:00:00", hours: "2h00", reason: "Maladie", justified: false }],
  }),
  [p + "delays"]: e(1, { delays: [{ date: "2026-12-02T08:40:00", minutes: 10, justified: true }] }),
  [p + "discussions"]: e(4, { unread_count: 1, discussions: [{ subject: "Sortie", unread: 1 }] }),
  [p + "next_alarm"]: e("unknown"),
};

async function main() {
  const dashboard = await Strategy.generate({ tv: true, rotate: 20 });
  assert.equal(dashboard.views.length, 1);
  assert.equal(dashboard.views[0].type, "panel");
  assert.deepEqual(dashboard.views[0].cards, [
    { type: "custom:pronote-dashboard-card", tv: true, rotate: 20 },
  ]);

  const config = findConfig(states);
  assert.equal(config.entityId, "sensor.pronote_dashboard_configuration_2");
  assert.equal(config.selectEntityId, "select.pronote_dashboard_enfant_2");
  assert.equal(config.children.length, 2);

  const model = buildModel(states, config.children[0], now);
  assert.equal(model.focusDay, "2027-01-04");
  assert.equal(model.next.subject, "Français <script>");
  assert.equal(model.tests.length, 1);
  assert.equal(model.todo.length, 2, "les devoirs en double sont fusionnés");
  assert.equal(model.overall, 15.5);
  assert.equal(model.delta, 1.5);
  assert.equal(model.periods.length, 2);
  assert.equal(model.unreadMessages, 1, "non lus, et non le nombre de discussions");
  assert.equal(model.life.unjustified, 1);
  assert.equal(model.alarm, null);

  const views = ["home", "week", "homework", "grades", "life", "messages"];
  for (const view of views) {
    const html = renderDashboard({ model, children: config.children, childIndex: 0, view, period: null });
    assert.doesNotMatch(html, /<script>|javascript:|undefined|NaN|\[object/, view);
  }

  const empty = buildModel({}, config.children[1], now);
  assert.ok(empty.empty);
  for (const view of views) {
    const html = renderDashboard({
      model: Object.assign({}, empty, { empty: false }),
      children: config.children,
      childIndex: 1,
      view,
      period: null,
    });
    assert.doesNotMatch(html, /undefined|NaN|\[object/, view);
  }
  // Panne Pronote : jamais de message rassurant à la place des données.
  const offline = {};
  Object.keys(states).forEach((id) => {
    offline[id] = id.startsWith(p) ? { state: "unavailable", attributes: {} } : states[id];
  });
  const broken = buildModel(offline, config.children[0], now);
  assert.ok(broken.degraded);
  assert.equal(broken.periods.length, 1, "pas de période fantôme");
  for (const view of views) {
    const html = renderDashboard({ model: broken, children: config.children, childIndex: 0, view, period: null });
    assert.doesNotMatch(html, /Rien à faire|Tout est à jour|En règle|Rien de neuf|Profitez bien/, view);
  }

  const raw = Object.assign({}, states, {
    [p + "punishments"]: e(1, { punishments: [{ date: "2026-12-03", nature: "Retenue", duration: "1:00:00", reasons: [] }] }),
    [p + "absences"]: e(1, { absences: [{ from: "2026-12-01T08:00:00", reason: "Maladie', 'Transport" }] }),
  });
  const events = buildModel(raw, config.children[0], now).life.events;
  assert.equal(events.find((x) => x.type === "Sanction").detail, "Retenue · 1 h");
  assert.equal(events.find((x) => x.type === "Absence").reason, "Maladie, Transport");
  console.log("Stratégie, carte et modèle : OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
