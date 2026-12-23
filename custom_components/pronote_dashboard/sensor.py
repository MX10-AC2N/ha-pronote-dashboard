"""Config sensor exposing children list for the dashboard JS."""

from __future__ import annotations

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    ATTR_CHILDREN,
    ATTR_SELECTED_SLUG,
    CONF_CHILDREN,
    CONF_NAME,
    CONF_PREFIX,
    CONF_SCHOOL,
    CONF_SLUG,
    DOMAIN,
    SENSOR_CONFIG,
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    async_add_entities([PronoteConfigSensor(hass, entry)])


class PronoteConfigSensor(SensorEntity):
    """Exposes children configuration as attributes for button-card templates."""

    _attr_has_entity_name = True
    _attr_name = "Configuration"
    _attr_icon = "mdi:school"
    _attr_translation_key = SENSOR_CONFIG

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_{SENSOR_CONFIG}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name="Pronote Dashboard",
            manufacturer="Pronote Dashboard",
            model="Multi-enfants",
        )
        self._attr_native_value = "ok"

    def _children(self) -> list[dict]:
        opts = self._entry.options.get(CONF_CHILDREN)
        if opts is not None:
            return opts
        return list(self._entry.data.get(CONF_CHILDREN, []))

    @property
    def extra_state_attributes(self) -> dict:
        children = self._children()
        # Compact structure for JS
        payload = [
            {
                "slug": c[CONF_SLUG],
                "name": c[CONF_NAME],
                "prefix": c[CONF_PREFIX],
                "school": c.get(CONF_SCHOOL, ""),
            }
            for c in children
        ]
        selected_slug = None
        # Try to read current select entity
        for state in self.hass.states.async_all("select"):
            if state.entity_id.endswith("_enfant") or (
                state.domain == "select"
                and DOMAIN in (state.attributes.get("attribution") or "")
            ):
                pass
        # Resolve via hass.data
        select_state = None
        data = self.hass.data.get(DOMAIN, {})
        select_entity_id = data.get("select_entity_id")
        if select_entity_id:
            select_state = self.hass.states.get(select_entity_id)
        if select_state and select_state.state not in (
            "unknown",
            "unavailable",
            None,
        ):
            name = select_state.state
            for c in payload:
                if c["name"] == name:
                    selected_slug = c["slug"]
                    break
        if not selected_slug and payload:
            selected_slug = payload[0]["slug"]

        return {
            ATTR_CHILDREN: payload,
            ATTR_SELECTED_SLUG: selected_slug,
            "count": len(payload),
        }

    async def async_added_to_hass(self) -> None:
        @callback
        def _refresh(*_args) -> None:
            self.async_write_ha_state()

        self.async_on_remove(
            self.hass.bus.async_listen(f"{DOMAIN}_child_changed", _refresh)
        )

        async def _entry_updated() -> None:
            self.async_write_ha_state()

        self.async_on_remove(
            self._entry.async_on_unload(
                self._entry.add_update_listener(
                    lambda hass, entry: hass.async_create_task(_entry_updated())
                )
            )
        )
