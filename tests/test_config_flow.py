"""Tests for the Pronote Dashboard config flow."""

from __future__ import annotations

from homeassistant import config_entries
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.pronote_dashboard.const import (
    CONF_CHILDREN,
    CONF_NAME,
    CONF_PREFIX,
    CONF_SCHOOL,
    DOMAIN,
)


async def test_user_flow_success(hass: HomeAssistant) -> None:
    """Test a successful config flow."""
    # 1. Initier le flux
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "child"

    # 2. Remplir le formulaire pour le premier enfant
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            CONF_NAME: "Marie",
            CONF_PREFIX: "sensor.pronote_marie_",
            CONF_SCHOOL: "Lycée Victor Hugo",
        },
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "add_another"

    # 3. Indiquer qu'on ne veut pas ajouter un autre enfant
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"add_another": False}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Pronote Dashboard"
    # v2.1: children live in options (source of truth)
    children = (result.get("options") or {}).get(CONF_CHILDREN) or result["data"].get(
        CONF_CHILDREN
    )
    assert children == [
        {
            "slug": "marie",
            "name": "Marie",
            "prefix": "sensor.pronote_marie_",
            "school": "Lycée Victor Hugo",
        }
    ]


async def test_user_flow_invalid_prefix(hass: HomeAssistant) -> None:
    """Test that an invalid prefix (not starting with sensor.) shows an error."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            CONF_NAME: "Marie",
            CONF_PREFIX: "invalid_prefix_",
            CONF_SCHOOL: "",
        },
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {CONF_PREFIX: "invalid_prefix"}


async def test_options_flow_add_child(hass: HomeAssistant) -> None:
    """Test adding a second child via the options flow."""
    # 1. Créer une entrée de configuration existante
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_CHILDREN: [
                {
                    "slug": "marie",
                    "name": "Marie",
                    "prefix": "sensor.pronote_marie_",
                    "school": "Lycée Victor Hugo",
                }
            ]
        },
    )
    entry.add_to_hass(hass)

    # 2. Démarrer le flux d'options
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "menu"

    # 3. Choisir "Ajouter un enfant"
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"action": "add"}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "add"

    # 4. Remplir le formulaire pour le nouvel enfant
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            CONF_NAME: "Luc",
            CONF_PREFIX: "sensor.pronote_luc_",
            CONF_SCHOOL: "Collège Jean Moulin",
        },
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "menu"

    # 5. Enregistrer les modifications
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"action": "done"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_CHILDREN] == [
        {
            "slug": "marie",
            "name": "Marie",
            "prefix": "sensor.pronote_marie_",
            "school": "Lycée Victor Hugo",
        },
        {
            "slug": "luc",
            "name": "Luc",
            "prefix": "sensor.pronote_luc_",
            "school": "Collège Jean Moulin",
        },
    ]
