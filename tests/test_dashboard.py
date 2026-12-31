"""Tests for automatic Lovelace dashboard setup."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock

from homeassistant.components.lovelace.const import ConfigNotFound
from homeassistant.core import HomeAssistant

from custom_components.pronote_dashboard.dashboard import (
    DASHBOARD_URL_PATH,
    STRATEGY_TYPE,
    _async_set_strategy_config,
)


async def test_strategy_is_saved_when_dashboard_config_is_missing(
    hass: HomeAssistant,
) -> None:
    """A newly created dashboard has no config yet, so save its strategy."""
    storage = AsyncMock()
    storage.async_load.side_effect = ConfigNotFound
    lovelace = SimpleNamespace(dashboards={DASHBOARD_URL_PATH: storage})

    await _async_set_strategy_config(
        hass,
        lovelace,
        {"url_path": DASHBOARD_URL_PATH},
        object,
        just_created=True,
    )

    storage.async_load.assert_awaited_once_with(False)
    storage.async_save.assert_awaited_once_with({"strategy": {"type": STRATEGY_TYPE}})


async def test_old_strategy_identifier_is_migrated(hass: HomeAssistant) -> None:
    """Replace the old strategy type with the registered custom element id."""
    storage = AsyncMock()
    storage.async_load.return_value = {
        "strategy": {"type": "custom:pronote-dashboard-strategy"}
    }
    lovelace = SimpleNamespace(dashboards={DASHBOARD_URL_PATH: storage})

    await _async_set_strategy_config(
        hass,
        lovelace,
        {"url_path": DASHBOARD_URL_PATH},
        object,
        just_created=False,
    )

    storage.async_save.assert_awaited_once_with(
        {"strategy": {"type": "custom:pronote"}}
    )


async def test_customised_dashboard_is_kept(hass: HomeAssistant) -> None:
    """A dashboard the user took control of must not be overwritten on restart."""
    storage = AsyncMock()
    storage.async_load.return_value = {"views": [{"title": "Perso"}]}
    lovelace = SimpleNamespace(dashboards={DASHBOARD_URL_PATH: storage})
    item = {"url_path": DASHBOARD_URL_PATH}

    await _async_set_strategy_config(hass, lovelace, item, object, False)
    storage.async_save.assert_not_awaited()

    await _async_set_strategy_config(hass, lovelace, item, object, False, True)
    storage.async_save.assert_awaited_once_with({"strategy": {"type": STRATEGY_TYPE}})
