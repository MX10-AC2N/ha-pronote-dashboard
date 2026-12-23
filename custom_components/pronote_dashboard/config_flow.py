"""Config flow for Pronote Dashboard — add / edit children via UI."""

from __future__ import annotations

import re
from typing import Any

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult
from homeassistant.helpers.selector import EntitySelector, EntitySelectorConfig

vol.Required(CONF_PREFIX): EntitySelector(
    EntitySelectorConfig(domain="sensor", integration="pronote")
)

from .const import (
    CONF_CHILDREN,
    CONF_NAME,
    CONF_PREFIX,
    CONF_SCHOOL,
    CONF_SLUG,
    DOMAIN,
)


def _slugify(name: str) -> str:
    slug = name.lower().strip()
    slug = re.sub(r"[àáâãäå]", "a", slug)
    slug = re.sub(r"[èéêë]", "e", slug)
    slug = re.sub(r"[ìíîï]", "i", slug)
    slug = re.sub(r"[òóôõö]", "o", slug)
    slug = re.sub(r"[ùúûü]", "u", slug)
    slug = re.sub(r"[ç]", "c", slug)
    slug = re.sub(r"[^a-z0-9]+", "_", slug)
    return slug.strip("_") or "enfant"


def _child_schema(defaults: dict | None = None) -> vol.Schema:
    d = defaults or {}
    return vol.Schema(
        {
            vol.Required(CONF_NAME, default=d.get(CONF_NAME, "")): str,
            vol.Required(CONF_PREFIX, default=d.get(CONF_PREFIX, "sensor.pronote_")): str,
            vol.Optional(CONF_SCHOOL, default=d.get(CONF_SCHOOL, "")): str,
        }
    )


class PronoteDashboardConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Initial setup: add first child, then optionally more."""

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
            name = user_input[CONF_NAME].strip()
            prefix = user_input[CONF_PREFIX].strip()
            school = (user_input.get(CONF_SCHOOL) or "").strip()

            if not name:
                errors[CONF_NAME] = "required"
            if not prefix:
                errors[CONF_PREFIX] = "required"
            elif not prefix.startswith("sensor."):
                errors[CONF_PREFIX] = "invalid_prefix"
            else:
                if not prefix.endswith("_"):
                    prefix = prefix + "_"
                slug = _slugify(name)
                # Ensure unique slug
                existing = {c[CONF_SLUG] for c in self._children}
                base = slug
                i = 2
                while slug in existing:
                    slug = f"{base}_{i}"
                    i += 1

                self._children.append(
                    {
                        CONF_SLUG: slug,
                        CONF_NAME: name,
                        CONF_PREFIX: prefix,
                        CONF_SCHOOL: school,
                    }
                )
                return await self.async_step_add_another()

        return self.async_show_form(
            step_id="child",
            data_schema=_child_schema(),
            errors=errors,
            description_placeholders={
                "count": str(len(self._children)),
            },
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
    """Add / remove / edit children after setup."""

    def __init__(self, entry: config_entries.ConfigEntry) -> None:
        self.entry = entry
        self._children: list[dict[str, str]] = list(
            entry.data.get(CONF_CHILDREN, [])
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
                # Persist children in both options and data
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

        options = [("add", "➕ Ajouter un enfant"), ("done", "✅ Enregistrer")]
        for i, child in enumerate(self._children):
            options.append((f"edit_{i}", f"✏️ {child[CONF_NAME]}"))
            options.append((f"remove_{i}", f"🗑️ Supprimer {child[CONF_NAME]}"))

        return self.async_show_form(
            step_id="menu",
            data_schema=vol.Schema(
                {
                    vol.Required("action"): selector.SelectSelector(
                        selector.SelectSelectorConfig(
                            options=[
                                {"value": v, "label": l} for v, l in options
                            ],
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
            name = user_input[CONF_NAME].strip()
            prefix = user_input[CONF_PREFIX].strip()
            school = (user_input.get(CONF_SCHOOL) or "").strip()
            if not name:
                errors[CONF_NAME] = "required"
            elif not prefix.startswith("sensor."):
                errors[CONF_PREFIX] = "invalid_prefix"
            else:
                if not prefix.endswith("_"):
                    prefix += "_"
                slug = _slugify(name)
                existing = {c[CONF_SLUG] for c in self._children}
                base = slug
                i = 2
                while slug in existing:
                    slug = f"{base}_{i}"
                    i += 1
                self._children.append(
                    {
                        CONF_SLUG: slug,
                        CONF_NAME: name,
                        CONF_PREFIX: prefix,
                        CONF_SCHOOL: school,
                    }
                )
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
            name = user_input[CONF_NAME].strip()
            prefix = user_input[CONF_PREFIX].strip()
            school = (user_input.get(CONF_SCHOOL) or "").strip()
            if not name:
                errors[CONF_NAME] = "required"
            elif not prefix.startswith("sensor."):
                errors[CONF_PREFIX] = "invalid_prefix"
            else:
                if not prefix.endswith("_"):
                    prefix += "_"
                self._children[self._edit_index] = {
                    CONF_SLUG: child[CONF_SLUG],  # keep slug stable
                    CONF_NAME: name,
                    CONF_PREFIX: prefix,
                    CONF_SCHOOL: school,
                }
                return await self.async_step_menu()

        return self.async_show_form(
            step_id="edit",
            data_schema=_child_schema(child),
            errors=errors,
            description_placeholders={"name": child[CONF_NAME]},
        )
