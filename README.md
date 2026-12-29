# Pronote Dashboard for Home Assistant

**v2.2.1** — Intégration HACS multi-enfants, **configuration 100 % depuis l’UI**, dashboard premium adaptatif généré par **stratégie Lovelace JS**.

[![HACS Validation](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml)
[![Lint](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml)
[![Tests](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml)

## Fonctionnalités

- **Config flow + Options** : ajouter / modifier / supprimer des enfants depuis *Paramètres → Appareils & services → Pronote Dashboard*
- **Sélecteur de capteur** : choisissez un capteur Pronote, le préfixe est détecté automatiquement
- **Dashboard auto** : stratégie Lovelace JS (`custom:pronote`), **sans `configuration.yaml`**
- **Onglets** par enfant en haut du tableau de bord (sélection persistée après redémarrage)
- **Infos premium** :
  - Mise en page éditoriale en tuiles adaptatives, avec hiérarchie visuelle renforcée
  - Agenda unifié des cours, devoirs et évaluations de la semaine
  - Synthèse du jour (cours restants, devoirs à rendre, évaluations et alertes)
  - Emploi du temps (navigation multi-jours, cours annulés / en cours)
  - Notes, moyennes par période et évolution par matière (comparaison avec la période précédente et la classe si disponible)
  - **Devoirs** à faire / en retard
  - Cantine
  - Évaluations
  - Vie scolaire détaillée (historique des absences, retards, motifs, justifications et **sanctions**)
  - Informations & sondages
  - État du serveur Pronote et date de la dernière synchronisation des données
  - Bandeau : moyenne, **réveil** (`next_alarm`), prochain cours, devoirs restants, **messages non lus**

## Prérequis

### Source des données : hass-pronote

**Pronote Dashboard dépend de [hass-pronote](https://github.com/delphiki/hass-pronote) pour obtenir les données Pronote.** Cette intégration ne se connecte pas elle-même à Pronote : elle lit les entités et attributs créés par hass-pronote, puis les présente dans le dashboard.

Installez et configurez hass-pronote en premier, puis vérifiez que ses capteurs Pronote sont présents et à jour dans Home Assistant. Sans ces entités, le dashboard ne peut pas afficher les emplois du temps, notes, devoirs ou autres informations.

### Dépendances

1. [hass-pronote](https://github.com/delphiki/hass-pronote) — requis pour la connexion à Pronote et la fourniture des entités et données.
2. [button-card](https://github.com/custom-cards/button-card) — carte Lovelace utilisée pour afficher le dashboard (HACS → Dashboard / Frontend).

## Installation

1. Installer et configurer [hass-pronote](https://github.com/delphiki/hass-pronote), puis vérifier que les capteurs de chaque enfant sont disponibles dans Home Assistant.
2. Installer [button-card](https://github.com/custom-cards/button-card) depuis HACS.
3. HACS → Dépôts personnalisés → URL de ce dépôt → **Integration**
4. Télécharger **Pronote Dashboard** et redémarrer Home Assistant.
5. *Paramètres → Appareils & services → Ajouter* → **Pronote Dashboard**
6. Pour chaque enfant, sélectionner un capteur fourni par hass-pronote (par exemple `sensor.pronote_dupont_lea_grades`) et renseigner l’établissement si souhaité.
7. **Redémarrer Home Assistant** pour que le tableau de bord **Pronote** apparaisse dans la barre latérale.

> ⚠️ La première création du dashboard nécessite un **redémarrage** pour que le panneau soit enregistré dans la sidebar (limitation Lovelace storage).

### Gérer les enfants plus tard

*Paramètres → Appareils & services → Pronote Dashboard → Configurer*

### Si le dashboard n’apparaît pas

1. *Paramètres → Tableaux de bord → Ajouter un tableau de bord*
2. Choisir une stratégie : `custom:pronote`
3. Ou appeler le service `pronote_dashboard.install_dashboard`, puis redémarrer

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
- Liste des enfants stockée dans **`entry.options`**
- Aucun fichier YAML de dashboard n’est généré ni requis

## Crédits

- [delphiki/hass-pronote](https://github.com/delphiki/hass-pronote)
- [button-card](https://github.com/custom-cards/button-card)
- Inspiré de [CABESTAN-NET/ha-pronote-dashboard](https://github.com/CABESTAN-NET/ha-pronote-dashboard)

## Licence

MIT
