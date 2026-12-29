const assert = require("node:assert/strict");

const registry = new Map();
global.HTMLElement = class {};
global.window = {};
global.customElements = {
  get: (name) => registry.get(name),
  define: (name, value) => registry.set(name, value),
};
global.setInterval = () => 0;
global.clearInterval = () => {};

require("../custom_components/pronote_dashboard/www/pronote-dashboard-strategy.js");

const tag = "ll-strategy-dashboard-pronote";
const strategy = registry.get(tag);
assert.ok(strategy, "Home Assistant strategy custom element was not registered");
assert.ok(
  window.customStrategies.some(
    (item) =>
      item.strategyType === "dashboard" &&
      `ll-strategy-dashboard-${item.type}` === tag,
  ),
  "Custom strategy metadata does not match the registered element",
);

async function main() {
  const dateKey = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const todayKey = dateKey(today);
  const yesterdayKey = dateKey(yesterday);
  const tomorrowKey = dateKey(tomorrow);
  const states = {
    "sensor.pronote_dashboard_configuration_2": {
      attributes: {
        select_entity_id: "select.pronote_dashboard_enfant_2",
        children: [
          {
            slug: "lea",
            name: "Léa",
            prefix: "sensor.pronote_lea_",
            school: "École",
          },
          {
            slug: "max",
            name: "Max",
            prefix: "sensor.pronote_max_",
            school: "École",
          },
        ],
      },
    },
    "sensor.pronote_lea_menus": {
      attributes: {
        menus: [
          {
            date: "2999-01-01",
            is_lunch: true,
            is_dinner: false,
            first_meal: [
              {
                name: "Salade verte",
                labels: [{ name: "Bio", color: "#228833" }],
              },
            ],
            main_meal: [{ name: "Poulet rôti", labels: [] }],
            dessert: ["Fruit frais"],
          },
        ],
      },
    },
    "sensor.pronote_lea_today_s_timetable": {
      attributes: {
        updated_at: new Date().toISOString(),
        lessons: [
          {
            start_at: `${todayKey}T08:00:00`,
            start_time: "08:00",
            lesson: "Cours annulé",
            canceled: true,
          },
        ],
      },
    },
    "sensor.pronote_lea_tomorrow_s_timetable": {
      attributes: {
        lessons: [
          {
            start_at: `${tomorrowKey}T09:00:00`,
            start_time: "09:00",
            lesson: "Mathématiques",
            teacher_name: "Mme Exemple",
            classroom: "B12",
            canceled: false,
          },
        ],
      },
    },
    "sensor.pronote_lea_homework": {
      attributes: {
        homework: [
          {
            date: yesterdayKey,
            subject: "Français",
            description: "Exercice en retard",
            done: false,
          },
          {
            date: todayKey,
            subject: "Sciences",
            description: "À rendre aujourd’hui",
            done: false,
          },
        ],
      },
    },
    "sensor.pronote_lea_period_s_homework": {
      attributes: {
        homework: [
          {
            date: yesterdayKey,
            subject: "Français",
            description: "Exercice en retard",
            done: false,
          },
          {
            date: tomorrowKey,
            subject: "Histoire",
            description: "Réviser le chapitre",
            done: false,
          },
        ],
      },
    },
    "sensor.pronote_lea_evaluations": {
      attributes: {
        evaluations: [
          {
            date: tomorrowKey,
            subject: "Anglais",
            name: "Vocabulaire",
            acquisitions: [],
          },
        ],
      },
    },
    "sensor.pronote_lea_averages": {
      attributes: {
        averages: [{ subject: "Mathématiques", average: 15, class: 12 }],
      },
    },
    "sensor.pronote_lea_averages_trimestre_1": {
      attributes: {
        averages: [{ subject: "Mathématiques", average: 13, class: 11 }],
      },
    },
    "sensor.pronote_lea_previous_periods": {
      attributes: {
        periods: [
          {
            id: "trimestre_1",
            name: "Trimestre 1",
            start: "2025-09-01",
            end: "2025-12-20",
          },
        ],
      },
    },
    "sensor.pronote_lea_absences": {
      attributes: {
        absences: [
          {
            from: `${todayKey}T08:00:00`,
            to: `${todayKey}T12:00:00`,
            hours: 4,
            days: 0.5,
            reason: "maladie & repos",
            justified: false,
          },
        ],
      },
    },
    "sensor.pronote_lea_absences_trimestre_1": {
      attributes: {
        absences: [
          {
            from: `${yesterdayKey}T08:00:00`,
            to: `${yesterdayKey}T09:00:00`,
            hours: 1,
            days: 0.1,
            reason: "Rendez-vous",
            justified: true,
          },
        ],
      },
    },
    "sensor.pronote_lea_delays": {
      attributes: {
        delays: [
          {
            date: yesterdayKey,
            minutes: 10,
            reasons: "Transport",
            justified: false,
          },
        ],
      },
    },
    "sensor.pronote_lea_punishments_trimestre_1": {
      attributes: {
        punishments: [
          {
            date: yesterdayKey,
            nature: "Observation",
            duration: "1 heure",
            homework: "Travail de réflexion",
            reasons: "Bavardage",
          },
        ],
      },
    },
    "sensor.pronote_lea_server_status": {
      state: "maintenance",
      attributes: { last_checked: new Date().toISOString() },
    },
  };
  const generated = await strategy.generate({}, { states });

  assert.equal(generated.views.length, 1);
  const cards = generated.views[0].sections.flatMap(
    (section) => section.cards || [],
  );
  const tabs = cards.filter((card) => card.template === "pronote_tab");
  assert.deepEqual(tabs.map((card) => card.name), ["Léa", "Max"]);
  assert.ok(tabs.every((card) => card.grid_options.columns === 4));
  const sections = generated.views[0].sections;
  assert.equal(sections.length, 8);
  assert.equal(sections[2].column_span, 3);
  assert.deepEqual(
    sections[2].cards.map((card) => card.grid_options.columns),
    [8, 4],
  );
  assert.equal(sections[3].column_span, 3);
  assert.deepEqual(
    sections[3].cards.map((card) => card.grid_options.columns),
    [8, 4],
  );
  assert.ok(sections.slice(4).every((section) => section.column_span === 3));
  assert.ok(
    sections
      .slice(4)
      .every((section) =>
        section.cards.every((card) => card.grid_options.columns === 6),
      ),
  );
  const isSelected = new Function(
    "entity",
    "name",
    "variables",
    generated.button_card_templates.pronote_tab.state[0].value.slice(3, -3),
  );
  assert.equal(isSelected(undefined, "Léa", {}), false);
  assert.equal(isSelected({ state: "Léa" }, "Léa", {}), true);
  assert.ok(
    generated.button_card_templates.pronote_core.triggers_update.includes(
      "sensor.pronote_dashboard_configuration_2",
    ),
  );
  assert.ok(
    generated.button_card_templates.pronote_core.triggers_update.includes(
      "select.pronote_dashboard_enfant_2",
    ),
  );
  assert.ok(
    generated.button_card_templates.pronote_core.triggers_update.includes(
      "sensor.pronote_lea_server_status",
    ),
  );
  assert.ok(
    cards.some(
      (card) =>
        card.template === "pronote_tab" &&
        card.entity === "select.pronote_dashboard_enfant_2",
    ),
  );
  const templates = cards.flatMap((card) =>
    Object.values(card.custom_fields || {}),
  );

  for (const template of templates) {
    if (typeof template === "string" && template.startsWith("[[[")) {
      new Function(
        "states",
        "entity",
        "variables",
        "hass",
        template.slice(3, -3),
      );
    }
  }
  const cantineTemplate = templates.find(
    (template) =>
      typeof template === "string" && template.includes("const formatItems"),
  );
  assert.ok(cantineTemplate, "Cantine template was not generated");
  const renderCantine = new Function(
    "states",
    "entity",
    "variables",
    "hass",
    cantineTemplate.slice(3, -3),
  );
  const cantineHtml = renderCantine(states, undefined, { css: "" }, {});
  assert.match(cantineHtml, /Salade verte \(Bio\)/);
  assert.match(cantineHtml, /Poulet rôti/);
  assert.match(cantineHtml, /Fruit frais/);
  assert.doesNotMatch(cantineHtml, /\[object Object\]/);

  const renderCard = (marker) => {
    const template = templates.find(
      (value) => typeof value === "string" && value.includes(marker),
    );
    assert.ok(template, `Card template containing "${marker}" was not generated`);
    return new Function(
      "states",
      "entity",
      "variables",
      "hass",
      template.slice(3, -3),
    )(states, undefined, { css: "" }, {});
  };
  const agendaHtml = renderCard("Agenda de la semaine");
  assert.match(agendaHtml, /Mathématiques/);
  assert.match(agendaHtml, /Histoire/);
  assert.match(agendaHtml, /Anglais/);
  assert.match(agendaHtml, /Évaluation/);

  const summaryHtml = renderCard("À retenir aujourd’hui");
  assert.match(summaryHtml, /1 devoir en retard/);
  assert.match(summaryHtml, /Cours annulé aujourd’hui/);
  assert.match(summaryHtml, /1<\/b><span>devoir à rendre/);

  const evolutionHtml = renderCard("Progression par matière");
  assert.match(evolutionHtml, /\+2,00/);
  assert.match(evolutionHtml, /classe 12,00/);

  const vieHtml = renderCard("Vie scolaire");
  assert.match(vieHtml, /2<\/b><span>absences/);
  assert.match(vieHtml, /Trimestre 1/);
  assert.match(vieHtml, /maladie &amp; repos/);
  assert.match(vieHtml, /Travail de réflexion/);

  const statusHtml = renderCard("Connexion et actualisation");
  assert.match(statusHtml, /Maintenance Pronote/);
  assert.match(statusHtml, /Dernière synchronisation des données/);

  const heroHtml = renderCard("hero-name");
  assert.match(heroHtml, /Léa/);
  assert.match(heroHtml, /Mathématiques/);
  assert.match(heroHtml, /3 devoirs/);
  assert.match(heroHtml, /Réveil Pronote/);
  assert.match(heroHtml, /Non configuré/);
  assert.doesNotMatch(heroHtml, /07:30|06:30/);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
