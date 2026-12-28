"""Config sensor exposing children list and entity IDs for the dashboard strategy."""

from __future__ import annotations

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    ATTR_CHILDREN,
    ATTR_CONFIG_ENTITY_ID,
    ATTR_SELECT_ENTITY_ID,
    ATTR_SELECTED_SLUG,
    CONF_CHILDREN,
    CONF_NAME,
    CONF_PREFIX,
    CONF_SCHOOL,
    CONF_SLUG,
    DOMAIN,
    SENSOR_CONFIG,
    VERSION,
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    async_add_entities([PronoteConfigSensor(hass, entry)])


class PronoteConfigSensor(SensorEntity):
    """Exposes children configuration as attributes for the Lovelace strategy / button-card."""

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
        # Options is the source of truth after first options save; data is fallback.
        opts = self._entry.options.get(CONF_CHILDREN)
        if opts is not None:
            return list(opts)
        return list(self._entry.data.get(CONF_CHILDREN, []))

    def _resolve_select_entity_id(self) -> str | None:
        data = self.hass.data.get(DOMAIN, {})
        eid = data.get("select_entity_id")
        if eid and self.hass.states.get(eid) is not None:
            return eid
        for state in self.hass.states.async_all("select"):
            if state.entity_id.endswith("_enfant") or state.entity_id.endswith(
                ".pronote_dashboard_enfant"
            ):
                return state.entity_id
        return data.get("select_entity_id")

    @property
    def extra_state_attributes(self) -> dict:
        children = self._children()
        payload = [
            {
                "slug": c[CONF_SLUG],
                "name": c[CONF_NAME],
                "prefix": c[CONF_PREFIX],
                "school": c.get(CONF_SCHOOL, ""),
            }
            for c in children
        ]

        select_entity_id = self._resolve_select_entity_id()
        selected_slug = None
        if select_entity_id:
            select_state = self.hass.states.get(select_entity_id)
            if select_state and select_state.state not in (
                "unknown",
                "unavailable",
                None,
                "",
            ):
                name = select_state.state
                for c in payload:
                    if c["name"] == name:
                        selected_slug = c["slug"]
                        break
        if not selected_slug and payload:
            selected_slug = payload[0]["slug"]

        config_entity_id = self.entity_id or "sensor.pronote_dashboard_configuration"

        return {
            ATTR_CHILDREN: payload,
            ATTR_SELECTED_SLUG: selected_slug,
            ATTR_SELECT_ENTITY_ID: select_entity_id
            or "select.pronote_dashboard_enfant",
            ATTR_CONFIG_ENTITY_ID: config_entity_id,
            "count": len(payload),
            "version": VERSION,
        }

    async def async_added_to_hass(self) -> None:
        self.hass.data.setdefault(DOMAIN, {})["config_entity_id"] = self.entity_id

        @callback
        def _refresh(*_args) -> None:
            self.async_write_ha_state()

        self.async_on_remove(
            self.hass.bus.async_listen(f"{DOMAIN}_child_changed", _refresh)
        )

        @callback
        def _entry_updated() -> None:
            self.async_write_ha_state()

        self.async_on_remove(
            self._entry.add_update_listener(lambda _hass, _entry: _entry_updated())
        )
