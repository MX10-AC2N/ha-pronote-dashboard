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
  const generated = await strategy.generate({}, {
    states: {
      "sensor.pronote_dashboard_configuration": {
        attributes: {
          children: [
            {
              slug: "lea",
              name: "Léa",
              prefix: "sensor.pronote_lea_",
              school: "École",
            },
          ],
        },
      },
    },
  });

  assert.equal(generated.views.length, 1);
  const cards = generated.views[0].sections.flatMap(
    (section) => section.cards || [],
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
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
