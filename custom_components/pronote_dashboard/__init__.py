"""Pronote Dashboard integration — multi-child UI config + Lovelace dashboard."""

from .strategy import async_register_strategy
from __future__ import annotations

import logging
import shutil
from pathlib import Path

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv

from .const import (
    CONF_CHILDREN,
    DASHBOARD_FILENAME,
    DASHBOARD_URL_PATH,
    DOMAIN,
    VERSION,
)

_LOGGER = logging.getLogger(__name__)

PLATFORMS = [Platform.SENSOR, Platform.SELECT]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    await async_register_strategy(hass)
    """Set up Pronote Dashboard from a config entry."""
    hass.data.setdefault(DOMAIN, {})
    hass.data[DOMAIN]["entry_id"] = entry.entry_id

    # Merge options over data for children list
    if CONF_CHILDREN in entry.options:
        # Keep a live reference for entities
        pass

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    # Remember select entity id once platforms are up
    async def _store_select_id() -> None:
        for state in hass.states.async_all("select"):
            if state.attributes.get("friendly_name") and "Enfant" in str(
                state.attributes.get("friendly_name", "")
            ):
                # Prefer unique_id match
                pass
        # Stable entity_id pattern: select.pronote_dashboard_enfant
        # Device name prefix may vary; search by unique_id suffix
        from homeassistant.helpers import entity_registry as er

        registry = er.async_get(hass)
        for ent in registry.entities.values():
            if (
                ent.domain == "select"
                and ent.platform == DOMAIN
                and ent.unique_id
                and ent.unique_id.endswith("_child")
            ):
                hass.data[DOMAIN]["select_entity_id"] = ent.entity_id
                break

    hass.async_create_task(_store_select_id())

    # Install / refresh dashboard YAML into /config/dashboards/
    await hass.async_add_executor_job(_install_dashboard, hass)

    # Service: reinstall dashboard file
    async def _handle_install_dashboard(call: ServiceCall) -> None:
        await hass.async_add_executor_job(_install_dashboard, hass)

    hass.services.async_register(
        DOMAIN, "install_dashboard", _handle_install_dashboard
    )

    entry.async_on_unload(entry.add_update_listener(_async_update_listener))

    _LOGGER.info(
        "Pronote Dashboard %s ready (%s child(ren))",
        VERSION,
        len(
            entry.options.get(CONF_CHILDREN)
            or entry.data.get(CONF_CHILDREN, [])
        ),
    )
    return True

async def _async_update_listener(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload and regenerate dashboard when options change."""
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_add_executor_job(_install_dashboard, hass)

async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        hass.data.pop(DOMAIN, None)
        if hass.services.has_service(DOMAIN, "install_dashboard"):
            hass.services.async_remove(DOMAIN, "install_dashboard")
    return unload_ok


def _install_dashboard(hass: HomeAssistant) -> None:
    """Generate and write the Lovelace dashboard for configured children."""
    from .dashboard_generator import generate_dashboard_yaml
    from .const import CONF_CHILDREN

    entry_id = hass.data.get(DOMAIN, {}).get("entry_id")
    children: list = []
    select_entity_id = hass.data.get(DOMAIN, {}).get(
        "select_entity_id", "select.pronote_dashboard_enfant"
    )
    config_entity_id = "sensor.pronote_dashboard_configuration"

    # Resolve entity ids from registry
    try:
        from homeassistant.helpers import entity_registry as er

        registry = er.async_get(hass)
        for ent in registry.entities.values():
            if ent.platform != DOMAIN:
                continue
            if ent.domain == "select" and ent.unique_id and ent.unique_id.endswith("_child"):
                select_entity_id = ent.entity_id
                hass.data[DOMAIN]["select_entity_id"] = select_entity_id
            if ent.domain == "sensor" and ent.unique_id and ent.unique_id.endswith("_config"):
                config_entity_id = ent.entity_id
    except Exception as err:  # noqa: BLE001
        _LOGGER.debug("Entity registry lookup: %s", err)

    for entry in hass.config_entries.async_entries(DOMAIN):
        children = list(
            entry.options.get(CONF_CHILDREN)
            or entry.data.get(CONF_CHILDREN, [])
        )
        break

    if not children:
        _LOGGER.warning("No children configured — dashboard not generated")
        return

    yaml_content = generate_dashboard_yaml(
        children,
        select_entity_id=select_entity_id,
        config_entity_id=config_entity_id,
    )

    dest_dir = Path(hass.config.path("dashboards"))
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / "pronote_dashboard.yaml"

    try:
        dest.write_text(yaml_content, encoding="utf-8")
        _LOGGER.info(
            "Dashboard generated at %s (%d child/ren). "
            "Declare it in configuration.yaml (see README).",
            dest,
            len(children),
        )
    except OSError as err:
        _LOGGER.error("Could not install dashboard: %s", err)
