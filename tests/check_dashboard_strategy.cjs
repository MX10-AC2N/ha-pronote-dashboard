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
  };
  const generated = await strategy.generate({}, { states });

  assert.equal(generated.views.length, 1);
  const cards = generated.views[0].sections.flatMap(
    (section) => section.cards || [],
  );
  const tabs = cards.filter((card) => card.template === "pronote_tab");
  assert.deepEqual(tabs.map((card) => card.name), ["Léa", "Max"]);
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
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
