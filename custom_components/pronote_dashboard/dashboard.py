"""Auto-create the Pronote Lovelace dashboard (strategy) — zero YAML for the user."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

DASHBOARD_URL_PATH = "pronote-dashboard"
DASHBOARD_TITLE = "Pronote"
DASHBOARD_ICON = "mdi:school"
STRATEGY_TYPE = "custom:pronote-dashboard-strategy"


async def async_ensure_dashboard(hass: HomeAssistant) -> None:
    """Create the Pronote dashboard in Lovelace storage if missing.

    After this, the user only needs the integration config flow — no
    configuration.yaml and no manual dashboard creation.
    """
    try:
        from homeassistant.components.lovelace.const import LOVELACE_DATA
    except ImportError:
        _LOGGER.debug("Lovelace const not available")
        return

    lovelace: Any = hass.data.get(LOVELACE_DATA)
    if lovelace is None:
        _LOGGER.info(
            "Lovelace data not ready yet — dashboard will appear after "
            "creating one manually with strategy %s, or on next restart",
            STRATEGY_TYPE,
        )
        return

    # --- 1. Register dashboard in the dashboards collection ---------------
    dashboards = getattr(lovelace, "dashboards", None)
    if dashboards is None:
        _LOGGER.debug("No lovelace.dashboards collection")
        return

    existing_id = None
    try:
        for item in dashboards.async_items():
            url = item.get("url_path") or item.get("id")
            if url in (DASHBOARD_URL_PATH, f"lovelace-{DASHBOARD_URL_PATH}"):
                existing_id = item.get("id")
                _LOGGER.info("Pronote dashboard already registered (%s)", existing_id)
                break
    except Exception as err:  # noqa: BLE001
        _LOGGER.debug("Listing dashboards failed: %s", err)

    if existing_id is None:
        try:
            created = await dashboards.async_create_item(
                {
                    "title": DASHBOARD_TITLE,
                    "icon": DASHBOARD_ICON,
                    "url_path": DASHBOARD_URL_PATH,
                    "show_in_sidebar": True,
                    "require_admin": False,
                }
            )
            existing_id = (
                created.get("id")
                if isinstance(created, dict)
                else getattr(created, "id", None)
            )
            _LOGGER.info("Pronote dashboard created in sidebar (id=%s)", existing_id)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning(
                "Could not auto-create dashboard (create it once in UI: "
                "Paramètres → Tableaux de bord → Ajouter, stratégie %s). Error: %s",
                STRATEGY_TYPE,
                err,
            )
            return

    # --- 2. Set strategy config on that dashboard -------------------------
    await _async_set_strategy_config(hass, lovelace, existing_id)


async def _async_set_strategy_config(
    hass: HomeAssistant, lovelace: Any, dashboard_id: str | None
) -> None:
    """Write strategy config so the dashboard uses our JS generator."""
    if not dashboard_id:
        return

    strategy_config = {"strategy": {"type": STRATEGY_TYPE}}

    # Path A: per-dashboard config collection (HA storage mode)
    configs = getattr(lovelace, "dashboards", None)
    # Some versions expose config via lovelace.get_dashboard / conf
    try:
        # DictStorageCollection style: lovelace._dashboards or similar
        dashboard_obj = None
        if hasattr(lovelace, "dashboards") and isinstance(lovelace.dashboards, dict):
            dashboard_obj = lovelace.dashboards.get(dashboard_id)
        elif hasattr(lovelace, "get_dashboard"):
            dashboard_obj = lovelace.get_dashboard(dashboard_id)

        if dashboard_obj is not None and hasattr(dashboard_obj, "async_save"):
            # LovelaceDashboard may have .config
            current = getattr(dashboard_obj, "config", None) or {}
            if isinstance(current, dict) and current.get("strategy", {}).get(
                "type"
            ) == STRATEGY_TYPE:
                _LOGGER.debug("Strategy already set on dashboard")
                return
            await dashboard_obj.async_save(strategy_config)
            _LOGGER.info("Strategy %s applied to dashboard", STRATEGY_TYPE)
            return
    except Exception as err:  # noqa: BLE001
        _LOGGER.debug("Dashboard object save path failed: %s", err)

    # Path B: websocket-equivalent storage helper
    try:
        from homeassistant.helpers.storage import Store

        # HA stores strategy dashboards as lovelace_dashboards + lovelace.<url_path>
        store = Store(hass, 1, f"lovelace.{DASHBOARD_URL_PATH}")
        data = await store.async_load()
        if isinstance(data, dict) and data.get("strategy", {}).get("type") == STRATEGY_TYPE:
            return
        await store.async_save(strategy_config)
        _LOGGER.info(
            "Strategy config written to storage lovelace.%s", DASHBOARD_URL_PATH
        )
    except Exception as err:  # noqa: BLE001
        _LOGGER.warning(
            "Could not write strategy config automatically (%s). "
            "In the Pronote dashboard, open the menu → Configure strategy → %s",
            err,
            STRATEGY_TYPE,
        )
