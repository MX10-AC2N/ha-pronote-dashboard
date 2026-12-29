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
