# Pronote Dashboard for Home Assistant

**v2.1** — Intégration HACS multi-enfants, **configuration 100 % depuis l’UI**, dashboard premium généré par **stratégie Lovelace JS**.

[![HACS Validation](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml)
[![Lint](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml)
[![Tests](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml)

## Fonctionnalités

- **Config flow + Options** : ajouter / modifier / supprimer des enfants depuis *Paramètres → Appareils & services → Pronote Dashboard*
- **Sélecteur de capteur** : choisissez un capteur Pronote, le préfixe est détecté automatiquement
- **Dashboard auto** : stratégie Lovelace JS (`custom:pronote-dashboard-strategy`), **sans `configuration.yaml`**
- **Onglets** par enfant en haut du tableau de bord (sélection persistée après redémarrage)
- **Infos premium** :
  - Emploi du temps (navigation multi-jours, cours annulés / en cours)
  - Notes & moyennes (périodes)
  - **Devoirs** à faire / en retard
  - Cantine
  - Évaluations
  - Vie scolaire (absences, retards, **sanctions**)
  - Informations & sondages
  - Bandeau : moyenne, **réveil** (`next_alarm`), prochain cours, devoirs restants, **messages non lus**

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
5. **Redémarrez Home Assistant une fois** pour que le tableau de bord **Pronote** apparaisse dans la barre latérale

> ⚠️ La première création du dashboard nécessite un **redémarrage** pour que le panneau soit enregistré dans la sidebar (limitation Lovelace storage).

### Gérer les enfants plus tard

*Paramètres → Appareils & services → Pronote Dashboard → Configurer*

### Si le dashboard n’apparaît pas

1. *Paramètres → Tableaux de bord → Ajouter un tableau de bord*
2. Choisir une stratégie : `custom:pronote-dashboard-strategy`
3. Ou appeler le service `pronote_dashboard.install_dashboard` (écrit aussi un YAML optionnel)

## Entités

| Entité | Rôle |
|---------|------|
| `select.pronote_dashboard_enfant` | Enfant affiché (onglets) — état restauré après reboot |
| `sensor.pronote_dashboard_configuration` | Liste des enfants + entity_ids (attributs pour la stratégie) |

Attributs utiles du sensor de configuration :

- `children` — liste `{ slug, name, prefix, school }`
- `select_entity_id` / `config_entity_id` — IDs réels (renommage supporté)
- `selected_slug`, `count`, `version`

## Architecture (v2.1)

- **Source de vérité du dashboard** : `www/pronote-dashboard-strategy.js` (stratégie Lovelace)
- `dashboard_generator.py` = **fallback optionnel** uniquement (service `install_dashboard`)
- Liste des enfants stockée dans **`entry.options`** (plus dans `data`)

## Crédits

- [delphiki/hass-pronote](https://github.com/delphiki/hass-pronote)
- [button-card](https://github.com/custom-cards/button-card)
- Inspiré de [CABESTAN-NET/ha-pronote-dashboard](https://github.com/CABESTAN-NET/ha-pronote-dashboard)

## Licence

MIT
