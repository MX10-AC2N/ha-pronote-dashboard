# Pronote Dashboard for Home Assistant

**v2** — Intégration HACS multi-enfants, **configuration 100 % depuis l’UI**.

[![HACS Validation](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml)
[![Lint](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml)
[![Tests](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml)

## Fonctionnalités

- **Config flow + Options** : ajouter / modifier / supprimer des enfants depuis *Paramètres → Appareils & services → Pronote Dashboard*
- **Sélecteur de capteur** : choisissez un capteur Pronote, le préfixe est détecté automatiquement
- **Dashboard auto** : apparaît dans la barre latérale (stratégie Lovelace), **sans `configuration.yaml`**
- **Onglets** par enfant en haut du tableau de bord
- Emploi du temps, notes, moyennes, cantine, évaluations, vie scolaire, infos

## Prérequis

1. [hass-pronote](https://github.com/delphiki/hass-pronote) (HACS → Intégrations)
2. [button-card](https://github.com/custom-cards/button-card) (HACS → Dashboard / Frontend)

## Installation

1. HACS → Dépôts personnalisés → URL de ce dépôt → **Integration**
2. Télécharger **Pronote Dashboard** → redémarrer HA
3. *Paramètres → Appareils & services → Ajouter* → **Pronote Dashboard**
4. Pour chaque enfant :
   - prénom
   - **un capteur Pronote** (ex. `sensor.pronote_dupont_lea_grades`)
   - établissement (optionnel)
5. Le dashboard **Pronote** s’ajoute tout seul dans la barre latérale

### Gérer les enfants plus tard

*Paramètres → Appareils & services → Pronote Dashboard → Configurer*

### Si le dashboard n’apparaît pas

1. *Paramètres → Tableaux de bord → Ajouter un tableau de bord*
2. Choisir une stratégie : `custom:pronote-dashboard-strategy`
3. Ou appeler le service `pronote_dashboard.install_dashboard`

## Entités

| Entité | Rôle |
|---------|------|
| `select.pronote_dashboard_enfant` | Enfant affiché (onglets) |
| `sensor.pronote_dashboard_configuration` | Liste des enfants (attributs) |

## Crédits

- [delphiki/hass-pronote](https://github.com/delphiki/hass-pronote)
- [button-card](https://github.com/custom-cards/button-card)
- Inspiré de [CABESTAN-NET/ha-pronote-dashboard](https://github.com/CABESTAN-NET/ha-pronote-dashboard)

## Licence

MIT
