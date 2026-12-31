# Pronote Dashboard for Home Assistant

**v3.0.0** — Intégration HACS multi-enfants, **configuration 100 % depuis l’UI**, tableau de bord pour **PC, mobile et TV**, sans dépendance à button-card.

[![HACS Validation](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/validate.yml)
[![Lint](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/lint.yml)
[![Tests](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml/badge.svg)](https://github.com/MX10-AC2N/ha-pronote-dashboard/actions/workflows/test.yml)

## Aperçu

*Données fictives.*

### TV

<img src="https://raw.githubusercontent.com/MX10-AC2N/ha-pronote-dashboard/main/docs/images/tv-accueil.png" alt="Accueil en mode TV, thème sombre" width="100%">

### PC

<img src="https://raw.githubusercontent.com/MX10-AC2N/ha-pronote-dashboard/main/docs/images/pc-accueil.png" alt="Accueil sur PC, thème clair" width="100%">

<details>
<summary>Vues Semaine et Notes</summary>

<img src="https://raw.githubusercontent.com/MX10-AC2N/ha-pronote-dashboard/main/docs/images/pc-semaine.png" alt="Vue Semaine" width="100%">

<img src="https://raw.githubusercontent.com/MX10-AC2N/ha-pronote-dashboard/main/docs/images/pc-notes.png" alt="Vue Notes" width="100%">

</details>

### Mobile

<p align="center">
  <img src="https://raw.githubusercontent.com/MX10-AC2N/ha-pronote-dashboard/main/docs/images/mobile-clair.png" alt="Accueil sur mobile, thème clair" width="45%">
  <img src="https://raw.githubusercontent.com/MX10-AC2N/ha-pronote-dashboard/main/docs/images/mobile-sombre.png" alt="Accueil sur mobile, thème sombre" width="45%">
</p>

## Fonctionnalités

- **Config flow + Options** : ajouter / modifier / supprimer des enfants depuis *Paramètres → Appareils & services → Pronote Dashboard*
- **Dashboard auto** : stratégie `custom:pronote` + carte `custom:pronote-dashboard-card`, **sans `configuration.yaml`**
- **Six vues** : Accueil, Semaine, Devoirs, Notes, Vie scolaire, Messages
- **Bandeau** : moyenne générale et évolution, prochain cours, devoirs, nouveautés, vie scolaire, réveil
- **Emploi du temps** : cours en cours / annulés / contrôles, pauses, date de reprise pendant les vacances
- **Notes** : dernières notes, moyennes par matière comparées à la classe et à la période précédente, compétences
- **Vie scolaire** : absences, retards, sanctions, justificatifs
- **Cantine, informations, messagerie**, état du serveur et heure de synchronisation
- **Thème** : suit le thème clair ou sombre de Home Assistant

## Mise en page et mode TV

La carte s’adapte à sa largeur : une colonne sur téléphone, deux sur tablette, trois sur PC.

Sur TV, l’accueil tient sur un écran sans défilement et alterne entre les enfants toutes les 30 s
(2 minutes de pause après une action). La détection se fait par le navigateur ; elle peut être forcée
en ajoutant `?tv=1` à l’adresse (`/pronote-dashboard?tv=1`), ou désactivée avec `?tv=0`.

Options possibles dans la stratégie :

```yaml
strategy:
  type: custom:pronote
  tv: true        # force le mode TV
  rotate: 45      # secondes entre deux enfants (0 = jamais)
  child: lea      # n’afficher qu’un enfant (slug ou prénom)
```

À la télécommande, les flèches déplacent la sélection entre menus et panneaux, et **OK** valide.

## Dépannage TV

Si un appareil affiche *Timeout waiting for strategy element*, ouvrez **sur cet appareil**
`http://<votre-home-assistant>:8123/pronote_dashboard/diagnostic.html` :
la page indique la version du navigateur et ce qui échoue.

## Prérequis

### Source des données : hass-pronote

**Pronote Dashboard dépend de [hass-pronote](https://github.com/delphiki/hass-pronote) pour obtenir les données Pronote.** Cette intégration ne se connecte pas elle-même à Pronote : elle lit les entités et attributs créés par hass-pronote, puis les présente dans le dashboard.

Installez et configurez hass-pronote en premier, puis vérifiez que ses capteurs Pronote sont présents et à jour dans Home Assistant. Sans ces entités, le dashboard ne peut pas afficher les emplois du temps, notes, devoirs ou autres informations.

### Dépendances

- [hass-pronote](https://github.com/delphiki/hass-pronote) — requis pour la connexion à Pronote et la fourniture des entités.
- Home Assistant **2025.2** ou plus récent.

## Installation

1. Installer et configurer [hass-pronote](https://github.com/delphiki/hass-pronote), puis vérifier que les capteurs de chaque enfant sont disponibles dans Home Assistant.
2. HACS → Dépôts personnalisés → URL de ce dépôt → **Integration**
3. Télécharger **Pronote Dashboard** et redémarrer Home Assistant.
4. *Paramètres → Appareils & services → Ajouter* → **Pronote Dashboard**
5. Pour chaque enfant, sélectionner un capteur fourni par hass-pronote (par exemple `sensor.pronote_dupont_lea_grades`) et renseigner l’établissement si souhaité.
6. **Redémarrer Home Assistant** pour que le tableau de bord **Pronote** apparaisse dans la barre latérale.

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

## Architecture

- **Source de vérité du dashboard** : `www/pronote-dashboard-strategy.js` (stratégie Lovelace)
- Liste des enfants stockée dans **`entry.options`**
- Aucun fichier YAML de dashboard n’est généré ni requis

## Crédits

- [delphiki/hass-pronote](https://github.com/delphiki/hass-pronote)
- Inspiré de [CABESTAN-NET/ha-pronote-dashboard](https://github.com/CABESTAN-NET/ha-pronote-dashboard)

## Licence

MIT
