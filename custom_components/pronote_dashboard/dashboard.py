"""Création automatique du tableau de bord Lovelace Pronote (stratégie)."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant

_LOGGER = logging.getLogger(__name__)

DASHBOARD_URL_PATH = "pronote-dashboard"
DASHBOARD_TITLE = "Pronote"
DASHBOARD_ICON = "mdi:school"
STRATEGY_TYPE = "custom:pronote"
LEGACY_STRATEGY_TYPES = ("custom:pronote-dashboard-strategy",)


async def async_ensure_dashboard(hass: HomeAssistant, force: bool = False) -> None:
    """Crée le tableau de bord Pronote dans Lovelace (mode storage) s'il manque.

    La collection de dashboards du core n'est pas exposée dans hass.data :
    on instancie la sienne (comme le fait le core pour le dashboard « Map »).
    ``force`` (service install_dashboard) réécrit la configuration même si
    l'utilisateur l'a personnalisée.

    Un redémarrage est nécessaire pour que le panneau apparaisse dans la barre
    latérale, le listener du core n'étant pas branché sur notre instance.
    """
    if hass.config.recovery_mode or hass.config.safe_mode:
        return

    try:
        from homeassistant.components.lovelace.const import LOVELACE_DATA
        from homeassistant.components.lovelace.dashboard import (
            DashboardsCollection,
            LovelaceStorage,
        )
        from homeassistant.exceptions import HomeAssistantError
    except ImportError:
        _LOGGER.debug("Pronote dashboard: Lovelace modules not available")
        return

    lovelace = hass.data.get(LOVELACE_DATA)
    if lovelace is None:
        _LOGGER.warning(
            "Pronote dashboard: Lovelace not loaded; create the dashboard in the UI "
            "with strategy %s",
            STRATEGY_TYPE,
        )
        return

    collection = DashboardsCollection(hass)
    await collection.async_load()

    item = next(
        (
            i
            for i in collection.async_items()
            if i.get("url_path") == DASHBOARD_URL_PATH
        ),
        None,
    )

    created = False
    if item is None:
        try:
            item = await collection.async_create_item(
                {
                    "title": DASHBOARD_TITLE,
                    "icon": DASHBOARD_ICON,
                    "url_path": DASHBOARD_URL_PATH,
                    "show_in_sidebar": True,
                    "require_admin": False,
                }
            )
            created = True
            _LOGGER.info(
                "Pronote dashboard created (id=%s). Redémarre Home Assistant pour "
                "qu'il apparaisse dans la barre latérale.",
                item.get("id"),
            )
        except HomeAssistantError as err:
            # ex. url_already_exists, url_path invalide
            _LOGGER.warning(
                "Pronote dashboard: création auto impossible (%s). "
                "Crée-le dans Paramètres → Tableaux de bord → Ajouter, "
                "stratégie %s",
                err,
                STRATEGY_TYPE,
            )
            return
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning(
                "Pronote dashboard: création auto impossible (%s). "
                "Crée-le dans Paramètres → Tableaux de bord → Ajouter, "
                "stratégie %s",
                err,
                STRATEGY_TYPE,
            )
            return

    await _async_set_strategy_config(
        hass, lovelace, item, LovelaceStorage, created, force
    )


async def _async_set_strategy_config(
    hass: HomeAssistant,
    lovelace: Any,
    item: dict,
    lovelace_storage_cls: Any,
    just_created: bool,
    force: bool = False,
) -> None:
    """Écrit la config de stratégie du dashboard (fichier .storage/lovelace.<url>)."""
    from homeassistant.components.lovelace.const import ConfigNotFound

    strategy_config = {"strategy": {"type": STRATEGY_TYPE}}

    # Objet "vivant" géré par HA au démarrage ; sinon on en instancie un
    # pour écrire le fichier de stockage du dashboard.
    try:
        storage = lovelace.dashboards.get(DASHBOARD_URL_PATH)
    except Exception:  # noqa: BLE001
        storage = None
    if storage is None:
        try:
            storage = lovelace_storage_cls(hass, item)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning(
                "Pronote dashboard: accès au stockage du dashboard impossible (%s). "
                "Ouvre le dashboard → menu → configuration de la vue → %s",
                err,
                STRATEGY_TYPE,
            )
            return

    try:
        try:
            current = await storage.async_load(False)
        except ConfigNotFound:
            current = None
        if current is not None and not force:
            # On ne remplace qu'un ancien identifiant : un dashboard personnalisé
            # (« Prendre le contrôle », options de stratégie) est conservé.
            strategy = (
                current.get("strategy") if isinstance(current, dict) else None
            ) or {}
            if strategy.get("type") not in LEGACY_STRATEGY_TYPES:
                _LOGGER.debug("Pronote dashboard: existing configuration kept")
                return
        await storage.async_save(strategy_config)
        _LOGGER.info("Pronote dashboard: strategy %s applied", STRATEGY_TYPE)
    except Exception as err:  # noqa: BLE001
        _LOGGER.warning(
            "Pronote dashboard: écriture auto de la stratégie impossible (%s). "
            "Ouvre le dashboard Pronote → menu → configuration de la vue → %s",
            err,
            STRATEGY_TYPE,
        )
        return

    if just_created:
        _LOGGER.info(
            "Pronote dashboard: redémarre Home Assistant pour finaliser l'installation."
        )
