"""Config flow — manage children 100 % from the HA UI."""

from __future__ import annotations

import re
from typing import Any

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import HomeAssistant, callback
from homeassistant.data_entry_flow import FlowResult
from homeassistant.helpers import selector

from .const import (
    CONF_CHILDREN,
    CONF_NAME,
    CONF_PREFIX,
    CONF_SCHOOL,
    CONF_SLUG,
    DOMAIN,
)

_KNOWN_SUFFIXES = (
    "today_s_timetable",
    "next_day_s_timetable",
    "period_s_timetable",
    "grades",
    "averages",
    "overall_average",
    "evaluations",
    "absences",
    "delays",
    "menus",
    "information_and_surveys",
    "class",
    "current_period",
    "homework",
)


def _slugify(name: str) -> str:
    slug = name.lower().strip()
    for a, b in (
        ("àáâãäå", "a"),
        ("èéêë", "e"),
        ("ìíîï", "i"),
        ("òóôõö", "o"),
        ("ùúûü", "u"),
        ("ç", "c"),
    ):
        for ch in a:
            slug = slug.replace(ch, b)
    slug = re.sub(r"[^a-z0-9]+", "_", slug)
    return slug.strip("_") or "enfant"


def _prefix_from_entity(entity_id: str) -> str | None:
    """Derive sensor.pronote_xxx_ from any Pronote sensor entity_id."""
    if not entity_id.startswith("sensor."):
        return None
    body = entity_id[len("sensor.") :]
    for suf in sorted(_KNOWN_SUFFIXES, key=len, reverse=True):
        if body.endswith("_" + suf):
            return "sensor." + body[: -len(suf)]
        if body.endswith(suf) and body[: -len(suf)].endswith("_"):
            return "sensor." + body[: -len(suf)]
    if "pronote" in body:
        parts = body.rsplit("_", 1)
        if len(parts) == 2:
            return "sensor." + parts[0] + "_"
    return None


def _child_schema(defaults: dict | None = None) -> vol.Schema:
    d = defaults or {}
    schema: dict[Any, Any] = {
        vol.Required(CONF_NAME, default=d.get(CONF_NAME, "")): selector.TextSelector(),
        # Capteur Pronote (recommandé) — le préfixe est dérivé automatiquement
        vol.Optional("sensor_entity"): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="sensor", multiple=False)
        ),
        vol.Optional(
            CONF_SCHOOL, default=d.get(CONF_SCHOOL, "")
        ): selector.TextSelector(),
        # Préfixe manuel si pas de capteur (ou override)
        vol.Optional(
            CONF_PREFIX, default=d.get(CONF_PREFIX, "")
        ): selector.TextSelector(),
    }
    return vol.Schema(schema)


def _resolve_child_input(
    user_input: dict[str, Any],
) -> tuple[dict[str, str], dict[str, str]]:
    """Validate form data → (child dict, errors)."""
    errors: dict[str, str] = {}
    name = (user_input.get(CONF_NAME) or "").strip()
    school = (user_input.get(CONF_SCHOOL) or "").strip()
    manual_prefix = (user_input.get(CONF_PREFIX) or "").strip()
    entity_id = user_input.get("sensor_entity") or ""

    if not name:
        errors[CONF_NAME] = "required"

    prefix = manual_prefix
    if not prefix and entity_id:
        derived = _prefix_from_entity(entity_id)
        if derived:
            prefix = derived
        else:
            errors["sensor_entity"] = "invalid_prefix"

    if prefix and not prefix.startswith("sensor."):
        errors[CONF_PREFIX] = "invalid_prefix"
    elif prefix and not prefix.endswith("_"):
        prefix = prefix + "_"

    if not prefix and "sensor_entity" not in errors and CONF_NAME not in errors:
        errors["sensor_entity"] = "required"
        errors[CONF_PREFIX] = "required"

    if errors:
        return {}, errors

    return {
        CONF_NAME: name,
        CONF_PREFIX: prefix,
        CONF_SCHOOL: school,
    }, {}


class PronoteDashboardConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Initial setup: add children from the UI."""

    VERSION = 1

    def __init__(self) -> None:
        self._children: list[dict[str, str]] = []

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        if self._async_current_entries():
            return self.async_abort(reason="already_configured")
        return await self.async_step_child()

    async def async_step_child(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}

        if user_input is not None:
            child, errors = _resolve_child_input(user_input)
            if not errors:
                slug = _slugify(child[CONF_NAME])
                existing = {c[CONF_SLUG] for c in self._children}
                base = slug
                i = 2
                while slug in existing:
                    slug = f"{base}_{i}"
                    i += 1
                child[CONF_SLUG] = slug
                self._children.append(child)
                return await self.async_step_add_another()

        return self.async_show_form(
            step_id="child",
            data_schema=_child_schema(),
            errors=errors,
            description_placeholders={"count": str(len(self._children))},
        )

    async def async_step_add_another(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        if user_input is not None:
            if user_input.get("add_another"):
                return await self.async_step_child()
            return self.async_create_entry(
                title="Pronote Dashboard",
                data={CONF_CHILDREN: self._children},
            )

        names = ", ".join(c[CONF_NAME] for c in self._children)
        return self.async_show_form(
            step_id="add_another",
            data_schema=vol.Schema(
                {vol.Required("add_another", default=False): bool}
            ),
            description_placeholders={"children": names},
        )

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: config_entries.ConfigEntry,
    ) -> config_entries.OptionsFlow:
        return PronoteDashboardOptionsFlow(config_entry)


class PronoteDashboardOptionsFlow(config_entries.OptionsFlow):
    """Add / edit / remove children after setup — all from UI."""

    def __init__(self, entry: config_entries.ConfigEntry) -> None:
        self.entry = entry
        self._children: list[dict[str, str]] = list(
            entry.options.get(CONF_CHILDREN)
            or entry.data.get(CONF_CHILDREN, [])
        )
        self._edit_index: int | None = None

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        return await self.async_step_menu()

    async def async_step_menu(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        if user_input is not None:
            action = user_input["action"]
            if action == "add":
                return await self.async_step_add()
            if action == "done":
                self.hass.config_entries.async_update_entry(
                    self.entry,
                    data={**self.entry.data, CONF_CHILDREN: self._children},
                )
                return self.async_create_entry(
                    title="",
                    data={CONF_CHILDREN: self._children},
                )
            if action.startswith("edit_"):
                self._edit_index = int(action.split("_", 1)[1])
                return await self.async_step_edit()
            if action.startswith("remove_"):
                idx = int(action.split("_", 1)[1])
                if 0 <= idx < len(self._children):
                    self._children.pop(idx)
                return await self.async_step_menu()

        options = [
            {"value": "add", "label": "➕ Ajouter un enfant"},
            {"value": "done", "label": "✅ Enregistrer"},
        ]
        for i, child in enumerate(self._children):
            options.append(
                {"value": f"edit_{i}", "label": f"✏️ {child[CONF_NAME]}"}
            )
            options.append(
                {
                    "value": f"remove_{i}",
                    "label": f"🗑️ Supprimer {child[CONF_NAME]}",
                }
            )

        return self.async_show_form(
            step_id="menu",
            data_schema=vol.Schema(
                {
                    vol.Required("action"): selector.SelectSelector(
                        selector.SelectSelectorConfig(
                            options=options,
                            mode=selector.SelectSelectorMode.LIST,
                        )
                    )
                }
            ),
            description_placeholders={
                "children": ", ".join(c[CONF_NAME] for c in self._children)
                or "(aucun)"
            },
        )

    async def async_step_add(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            child, errors = _resolve_child_input(user_input)
            if not errors:
                slug = _slugify(child[CONF_NAME])
                existing = {c[CONF_SLUG] for c in self._children}
                base = slug
                i = 2
                while slug in existing:
                    slug = f"{base}_{i}"
                    i += 1
                child[CONF_SLUG] = slug
                self._children.append(child)
                return await self.async_step_menu()

        return self.async_show_form(
            step_id="add",
            data_schema=_child_schema(),
            errors=errors,
        )

    async def async_step_edit(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        assert self._edit_index is not None
        child = self._children[self._edit_index]
        errors: dict[str, str] = {}

        if user_input is not None:
            updated, errors = _resolve_child_input(user_input)
            if not errors:
                updated[CONF_SLUG] = child[CONF_SLUG]
                self._children[self._edit_index] = updated
                return await self.async_step_menu()

        defaults = {
            CONF_NAME: child.get(CONF_NAME, ""),
            CONF_PREFIX: child.get(CONF_PREFIX, ""),
            CONF_SCHOOL: child.get(CONF_SCHOOL, ""),
        }
        return self.async_show_form(
            step_id="edit",
            data_schema=_child_schema(defaults),
            errors=errors,
            description_placeholders={"name": child[CONF_NAME]},
        )
