class PronoteDashboardStrategy extends HTMLElement {
  static async generate(config, hass) {
    const cfgState = hass.states["sensor.pronote_dashboard_configuration"];
    const children = cfgState?.attributes?.children || [];

    if (children.length === 0) {
      return {
        views: [{
          title: "Pronote",
          path: "pronote",
          icon: "mdi:school",
          cards: [{
            type: "markdown",
            content:
              "## Aucun enfant configuré\n\n" +
              "Rendez-vous dans **Paramètres → Appareils et services → " +
              "Pronote Dashboard → Configurer** pour en ajouter.",
          }],
        }],
      };
    }

    const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    const views = children.map((child, index) => ({
      title: child.name,
      path: `${slug(child.name)}-${index}`,
      icon: "mdi:account-school",
      cards: [
        {
          type: "markdown",
          content:
            `## ${child.name}\n\n` +
            `**Établissement :** ${child.etablissement || "N/A"}`,
        },
        // ↓↓↓ PORTE TON CONTENU EXISTANT ICI ↓↓↓
        // Exemple :
        // {
        //   type: "custom:button-card",
        //   template: "pronote_tab",
        //   entity: `sensor.${child.prefix}today_s_timetable`,
        // },
      ],
    }));

    return { views };
  }
}

customElements.define("ll-strategy-dashboard-pronote", PronoteDashboardStrategy);

window.customStrategies = window.customStrategies || [];
window.customStrategies.push({
  type: "pronote",
  strategyType: "dashboard",
  name: "Pronote Dashboard",
  description: "Dashboard multi-enfants généré dynamiquement.",
  documentationURL: "https://github.com/MX10-AC2N/ha-pronote-dashboard",
});
