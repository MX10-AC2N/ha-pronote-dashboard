"""Select entity to switch active child (tabs backend)."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.restore_state import RestoreEntity

from .const import (
    CONF_CHILDREN,
    CONF_NAME,
    CONF_SLUG,
    DOMAIN,
    SELECT_CHILD,
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    async_add_entities([PronoteChildSelect(hass, entry)])


class PronoteChildSelect(SelectEntity, RestoreEntity):
    """Choose which child is displayed on the Pronote dashboard."""

    _attr_has_entity_name = True
    _attr_name = "Enfant"
    _attr_icon = "mdi:account-school"
    _attr_translation_key = SELECT_CHILD

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_{SELECT_CHILD}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name="Pronote Dashboard",
            manufacturer="Pronote Dashboard",
            model="Multi-enfants",
        )
        self._attr_options: list[str] = []
        self._slug_by_name: dict[str, str] = {}
        self._current: str | None = None
        self._rebuild_options()

    def _children(self) -> list[dict]:
        opts = self._entry.options.get(CONF_CHILDREN)
        if opts is not None:
            return list(opts)
        return list(self._entry.data.get(CONF_CHILDREN, []))

    def _rebuild_options(self) -> None:
        children = self._children()
        self._slug_by_name = {c[CONF_NAME]: c[CONF_SLUG] for c in children}
        self._attr_options = [c[CONF_NAME] for c in children]
        if self._current not in self._attr_options:
            self._current = self._attr_options[0] if self._attr_options else None

    @property
    def current_option(self) -> str | None:
        return self._current

    async def async_select_option(self, option: str) -> None:
        if option not in self._attr_options:
            return
        self._current = option
        self.async_write_ha_state()
        self.hass.bus.async_fire(f"{DOMAIN}_child_changed", {"name": option})

    @property
    def selected_slug(self) -> str | None:
        if not self._current:
            return None
        return self._slug_by_name.get(self._current)

    async def async_added_to_hass(self) -> None:
        self._rebuild_options()

        last = await self.async_get_last_state()
        if (
            last
            and last.state not in ("unknown", "unavailable", None, "")
            and last.state in self._attr_options
        ):
            self._current = last.state
            self.async_write_ha_state()

        self.hass.data.setdefault(DOMAIN, {})["select_entity_id"] = self.entity_id

        @callback
        def _entry_updated() -> None:
            self._rebuild_options()
            self.async_write_ha_state()

        self.async_on_remove(
            self._entry.add_update_listener(lambda _hass, _entry: _entry_updated())
        )
