# Pronote Dashboard for Home Assistant

**v2** — Custom integration HACS : configuration multi-enfants 100 % UI, un seul dashboard premium avec **onglets par enfant**.

[![Validate](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml)
[![Lint](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml)

## Fonctionnalités

- **Config flow** : ajoutez Léa, Tom, … depuis *Paramètres → Appareils & services*
- **Options** : ajouter / modifier / supprimer un enfant sans toucher au YAML
- **Onglets** en haut du dashboard pour basculer d’un enfant à l’autre
- Génération automatique de `dashboards/pronote_dashboard.yaml`
- Emploi du temps, notes, moyennes, cantine, évaluations, vie scolaire, infos

## Prérequis

1. [hass-pronote](https://github.com/delphiki/hass-pronote) (HACS → Intégrations)
2. [button-card](https://github.com/custom-cards/button-card) (HACS → Dashboard / Frontend)

## Installation HACS

1. HACS → Menu `⋮` → **Dépôts personnalisés**
2. URL de ce dépôt, catégorie **Integration**
3. Télécharger **Pronote Dashboard**
4. Redémarrer Home Assistant
5. *Paramètres → Appareils & services → Ajouter une intégration* → **Pronote Dashboard**
6. Ajoutez vos enfants (prénom + préfixe capteurs, ex. `sensor.pronote_dupont_lea_`)

### Déclarer le dashboard

L’intégration écrit le fichier automatiquement. Ajoutez dans `configuration.yaml` :

```yaml
lovelace:
  dashboards:
    pronote-dashboard:
      mode: yaml
      title: Pronote
      icon: mdi:school
      show_in_sidebar: true
      filename: dashboards/pronote_dashboard.yaml
```

Redémarrez (ou rechargez les dashboards). Un service `pronote_dashboard.install_dashboard` régénère le YAML après un changement d’enfants.

## Trouver le préfixe des capteurs

*Paramètres → Entités* → chercher `pronote`.  
Exemple : `sensor.pronote_dupont_lea_today_s_timetable` → préfixe **`sensor.pronote_dupont_lea_`**.

## Entités créées

| Entité | Rôle |
|---------|------|
| `select.pronote_dashboard_enfant` | Onglet actif (enfant sélectionné) |
| `sensor.pronote_dashboard_configuration` | Liste des enfants (attributs pour le dashboard) |

## Structure du dépôt

```text
custom_components/pronote_dashboard/
  __init__.py
  manifest.json
  config_flow.py
  sensor.py
  select.py
  dashboard_generator.py
  services.yaml
  strings.json
  translations/
hacs.json
README.md
LICENSE
```

## Crédits

- Intégration Pronote : [delphiki/hass-pronote](https://github.com/delphiki/hass-pronote)
- Cartes : [button-card](https://github.com/custom-cards/button-card)
- Dashboard inspiré de [CABESTAN-NET/ha-pronote-dashboard](https://github.com/CABESTAN-NET/ha-pronote-dashboard)

## Licence

MIT
