"""Enregistrement du fichier JS (stratégie + carte) auprès du frontend."""

from __future__ import annotations

import logging

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.components.lovelace.resources import ResourceStorageCollection
from homeassistant.core import HomeAssistant

from .const import DOMAIN, VERSION

_LOGGER = logging.getLogger(__name__)

STATIC_URL_PATH = f"/{DOMAIN}"
STATIC_DIR = f"custom_components/{DOMAIN}/www"
STRATEGY_FILE = "pronote-dashboard-strategy.js"
STRATEGY_URL = f"{STATIC_URL_PATH}/{STRATEGY_FILE}"
# La version sert au cache-busting : elle suit celle de l'intégration.
STRATEGY_VERSIONED_URL = f"{STRATEGY_URL}?v={VERSION}"

# Clé séparée de hass.data[DOMAIN] : un chemin statique survit aux rechargements.
_STATIC_REGISTERED = f"{DOMAIN}_static_registered"


async def async_register_static_path(hass: HomeAssistant) -> None:
    """Expose custom_components/pronote_dashboard/www sous /pronote_dashboard."""
    if hass.data.get(_STATIC_REGISTERED) or getattr(hass, "http", None) is None:
        return
    try:
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    STATIC_URL_PATH,
                    hass.config.path(STATIC_DIR),
                    cache_headers=False,
                )
            ]
        )
        hass.data[_STATIC_REGISTERED] = True
    except Exception as exc:  # noqa: BLE001
        _LOGGER.warning("Pronote dashboard: static path failed: %s", exc)


def _register_extra_js(hass: HomeAssistant) -> None:
    """Charge le module au démarrage du frontend, avant tout tableau de bord.

    Sans cela, la stratégie n'est chargée qu'avec les ressources Lovelace et un
    appareil lent (TV) peut dépasser le délai de 5 s imposé par le frontend.
    ``es5=True`` couvre le frontend « legacy » servi aux navigateurs anciens.
    """
    if "frontend" not in hass.config.components:
        return
    add_extra_js_url(hass, STRATEGY_VERSIONED_URL)
    add_extra_js_url(hass, STRATEGY_VERSIONED_URL, es5=True)


async def async_register_strategy(hass: HomeAssistant) -> None:
    """Chemin statique, module frontend et ressource Lovelace (pour Cast)."""
    await async_register_static_path(hass)
    _register_extra_js(hass)
    await _async_register_resource(hass)


def _manual_resource_hint() -> str:
    return f"url: {STRATEGY_VERSIONED_URL} (type: module)"


async def _async_register_resource(hass: HomeAssistant) -> None:
    """Ajoute ou met à jour la ressource Lovelace, sans toucher aux autres."""
    lovelace = hass.data.get(LOVELACE_DATA)
    resources = getattr(lovelace, "resources", None)

    # Mode YAML : la collection est en lecture seule.
    if not isinstance(resources, ResourceStorageCollection):
        _LOGGER.info(
            "Pronote dashboard: ressources Lovelace non modifiables ; si besoin, "
            "ajoutez manuellement %s",
            _manual_resource_hint(),
        )
        return

    try:
        # INDISPENSABLE : la collection est chargée paresseusement. Écrire dedans
        # avant son chargement écraserait toutes les ressources de l'utilisateur.
        if not resources.loaded:
            await resources.async_get_info()

        ours = [
            item
            for item in resources.async_items() or []
            if item.get("url", "").split("?")[0] == STRATEGY_URL
        ]

        if not ours:
            await resources.async_create_item(
                {"res_type": "module", "url": STRATEGY_VERSIONED_URL}
            )
            return

        first, *duplicates = ours
        if first.get("url") != STRATEGY_VERSIONED_URL:
            # Le schéma attend "res_type" (pas "type") à l'écriture.
            await resources.async_update_item(
                first["id"], {"res_type": "module", "url": STRATEGY_VERSIONED_URL}
            )
        for item in duplicates:
            await resources.async_delete_item(item["id"])
    except Exception as exc:  # noqa: BLE001
        _LOGGER.warning(
            "Pronote dashboard: ressource Lovelace non enregistrée (%s). "
            "Ajoutez-la manuellement : %s",
            exc,
            _manual_resource_hint(),
        )
