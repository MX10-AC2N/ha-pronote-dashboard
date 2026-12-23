"""Enregistrement de la stratégie de dashboard Pronote."""

from __future__ import annotations

import logging

from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant

_LOGGER = logging.getLogger(__name__)

STATIC_URL_PATH = "/pronote_dashboard"
STATIC_DIR = "custom_components/pronote_dashboard/www"
STRATEGY_URL = f"{STATIC_URL_PATH}/pronote-dashboard-strategy.js"


async def async_register_strategy(hass: HomeAssistant) -> None:
    """Enregistre le chemin statique et la ressource Lovelace."""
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

    try:
        from homeassistant.components.lovelace.const import LOVELACE_DATA

        lovelace = hass.data.get(LOVELACE_DATA)
        resources = getattr(lovelace, "resources", None) if lovelace else None
        if resources is None:
            _LOGGER.info(
                "Pronote dashboard: Lovelace non-storage, ajoute manuellement "
                "la ressource %s (type: module)",
                STRATEGY_URL,
            )
            return

        for item in resources.async_items():
            if item.get("url", "").endswith("pronote-dashboard-strategy.js"):
                _LOGGER.info("Pronote dashboard: Lovelace resource already present")
                return

        await resources.async_create_item(
            {
                "url": STRATEGY_URL,
                "type": "module",
            }
        )
        _LOGGER.info("Pronote dashboard: Lovelace resource auto-registered")
    except Exception as exc:  # noqa: BLE001
        _LOGGER.warning(
            "Pronote dashboard: could not auto-register Lovelace resource "
            "(add it manually: url=%s, type=module). Error: %s",
            STRATEGY_URL,
            exc,
        )
