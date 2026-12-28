"""Pronote Dashboard — multi-enfants, 100 % UI Home Assistant."""

from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er

from .const import CONF_CHILDREN, DOMAIN, VERSION
from .dashboard import async_ensure_dashboard
from .strategy import async_register_strategy

_LOGGER = logging.getLogger(__name__)

PLATFORMS = [Platform.SENSOR, Platform.SELECT]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Pronote Dashboard from a config entry."""
    hass.data.setdefault(DOMAIN, {})
    hass.data[DOMAIN]["entry_id"] = entry.entry_id
    hass.data[DOMAIN]["version"] = VERSION

    # 1) JS strategy + Lovelace resource
    await async_register_strategy(hass)

    # 2) Entities (select enfant + sensor config)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    # 3) Remember select / config entity_ids
    @callback
    def _store_entity_ids() -> None:
        registry = er.async_get(hass)
        for ent in registry.entities.values():
            if ent.platform != DOMAIN:
                continue
            if (
                ent.domain == "select"
                and ent.unique_id
                and ent.unique_id.endswith("_child")
            ):
                hass.data[DOMAIN]["select_entity_id"] = ent.entity_id
            if (
                ent.domain == "sensor"
                and ent.unique_id
                and ent.unique_id.endswith("_config")
            ):
                hass.data[DOMAIN]["config_entity_id"] = ent.entity_id

    _store_entity_ids()
    hass.async_create_task(_async_delayed_store(hass, _store_entity_ids))

    # 4) Auto-create sidebar dashboard (strategy JS — no YAML)
    await async_ensure_dashboard(hass)

    # 5) Service: re-apply strategy / recreate sidebar dashboard
    async def _handle_install_dashboard(_call: ServiceCall) -> None:
        await async_ensure_dashboard(hass)
        _LOGGER.info(
            "Pronote dashboard strategy re-applied. "
            "Redémarrez Home Assistant si le panneau n'apparaît pas dans la barre latérale."
        )

    if not hass.services.has_service(DOMAIN, "install_dashboard"):
        hass.services.async_register(
            DOMAIN, "install_dashboard", _handle_install_dashboard
        )

    entry.async_on_unload(entry.add_update_listener(_async_update_listener))

    n = len(entry.options.get(CONF_CHILDREN) or entry.data.get(CONF_CHILDREN, []))
    _LOGGER.info(
        "Pronote Dashboard %s ready (%s child(ren)). "
        "Si le tableau de bord n'apparaît pas dans la barre latérale, "
        "redémarrez Home Assistant une fois.",
        VERSION,
        n,
    )
    return True


async def _async_delayed_store(hass: HomeAssistant, store_fn) -> None:
    """Re-run entity_id discovery shortly after setup."""
    from homeassistant.helpers.event import async_call_later

    async def _run(_now) -> None:
        store_fn()

    async_call_later(hass, 2.0, _run)


async def _async_update_listener(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload when options (children list) change."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        hass.data.pop(DOMAIN, None)
        if hass.services.has_service(DOMAIN, "install_dashboard"):
            hass.services.async_remove(DOMAIN, "install_dashboard")
    return unload_ok
