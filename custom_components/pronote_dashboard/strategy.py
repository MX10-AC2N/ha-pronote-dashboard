"""Enregistrement du chemin statique et de la ressource Lovelace Pronote."""

from __future__ import annotations

import logging

from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant

_LOGGER = logging.getLogger(__name__)

DOMAIN = "pronote_dashboard"
STATIC_URL_PATH = f"/{DOMAIN}"
STATIC_DIR = f"custom_components/{DOMAIN}/www"
STRATEGY_FILE = "pronote-dashboard-strategy.js"
STRATEGY_URL = f"{STATIC_URL_PATH}/{STRATEGY_FILE}"
# À incrémenter à chaque modification du JS (cache-busting navigateur)
STRATEGY_VERSION = "2.2.0"


async def async_register_static_path(hass: HomeAssistant) -> None:
    """Expose custom_components/pronote_dashboard/www sous /pronote_dashboard."""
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
        _LOGGER.info("Pronote dashboard: static path registered")
    except Exception as exc:  # noqa: BLE001
        _LOGGER.warning("Pronote dashboard: static path failed: %s", exc)


async def async_register_strategy(hass: HomeAssistant) -> None:
    """Enregistre le chemin statique puis la ressource Lovelace (module JS)."""
    await async_register_static_path(hass)
    await _async_register_resource(hass)


async def _async_register_resource(hass: HomeAssistant) -> None:
    """Ajoute (ou met à jour) la ressource Lovelace pointant sur la stratégie."""
    from homeassistant.components.lovelace.const import LOVELACE_DATA
    from homeassistant.components.lovelace.resources import ResourceStorageCollection

    lovelace = hass.data.get(LOVELACE_DATA)
    if lovelace is None:
        # Lovelace n'est pas encore chargé : rappeler la fonction après
        # EVENT_HOMEASSISTANT_STARTED (voir __init__.py).
        _LOGGER.warning(
            "Pronote dashboard: Lovelace not loaded yet, resource not registered. "
            "Provide it again after startup or add manually: url=%s?v=%s, type=module",
            STRATEGY_URL,
            STRATEGY_VERSION,
        )
        return

    resources = getattr(lovelace, "resources", None)

    # Mode YAML : ResourceYAMLCollection n'expose pas async_create_item.
    if not isinstance(resources, ResourceStorageCollection):
        _LOGGER.warning(
            "Pronote dashboard: Lovelace resources are not in storage mode. "
            "Add this to configuration.yaml:\n"
            "lovelace:\n"
            "  resources:\n"
            "    - url: %s?v=%s\n"
            "      type: module",
            STRATEGY_URL,
            STRATEGY_VERSION,
        )
        return

    url = f"{STRATEGY_URL}?v={STRATEGY_VERSION}"

    try:
        for item in resources.async_items() or []:
            if item.get("url", "").split("?")[0] != STRATEGY_URL:
                continue
            if item.get("url") != url:
                # Le schéma attend "res_type" (pas "type") à l'écriture.
                await resources.async_update_item(
                    item["id"], {"res_type": "module", "url": url}
                )
                _LOGGER.info(
                    "Pronote dashboard: Lovelace resource updated to v%s",
                    STRATEGY_VERSION,
                )
            else:
                _LOGGER.info("Pronote dashboard: Lovelace resource already present")
            return

        await resources.async_create_item({"res_type": "module", "url": url})
        _LOGGER.info("Pronote dashboard: Lovelace resource auto-registered")
    except Exception as exc:  # noqa: BLE001
        _LOGGER.warning(
            "Pronote dashboard: could not register Lovelace resource "
            "(add it manually: url=%s, type=module). Error: %s",
            url,
            exc,
        )
