"""Installation complète : ressources Lovelace, options et préfixes."""

from __future__ import annotations

import pytest
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.pronote_dashboard.config_flow import _prefix_from_entity
from custom_components.pronote_dashboard.const import CONF_CHILDREN, DOMAIN
from custom_components.pronote_dashboard.strategy import (
    STRATEGY_URL,
    STRATEGY_VERSIONED_URL,
    _async_register_resource,
)

BUTTON_CARD = "/hacsfiles/button-card/button-card.js"


def _child(slug: str) -> dict[str, str]:
    return {
        "slug": slug,
        "name": slug.title(),
        "prefix": f"sensor.pronote_{slug}_",
        "school": "",
    }


async def test_resource_registration_keeps_other_resources(
    hass: HomeAssistant, hass_storage
) -> None:
    """Une collection pas encore chargée ne doit jamais être écrasée."""
    hass_storage["lovelace_resources"] = {
        "version": 1,
        "key": "lovelace_resources",
        "data": {
            "items": [
                {"id": "a", "type": "module", "url": BUTTON_CARD},
                {"id": "b", "type": "module", "url": f"{STRATEGY_URL}?v=2.2.1"},
                {"id": "c", "type": "module", "url": f"{STRATEGY_URL}?v=2.0.0"},
            ]
        },
    }
    assert await async_setup_component(hass, "lovelace", {})

    await _async_register_resource(hass)
    await _async_register_resource(hass)

    urls = [i["url"] for i in hass.data[LOVELACE_DATA].resources.async_items()]
    assert urls == [BUTTON_CARD, STRATEGY_VERSIONED_URL]


async def test_adding_a_child_reloads_the_entry(hass: HomeAssistant) -> None:
    """Les options modifiées sont appliquées sans erreur."""
    entry = MockConfigEntry(
        domain=DOMAIN, data={}, options={CONF_CHILDREN: [_child("lea")]}
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    hass.config_entries.async_update_entry(
        entry, options={CONF_CHILDREN: [_child("lea"), _child("max")]}
    )
    await hass.async_block_till_done()

    select = hass.states.async_all("select")[0]
    assert select.attributes["options"] == ["Lea", "Max"]
    config = hass.states.async_all("sensor")[0]
    assert config.attributes["count"] == 2
    assert config.attributes["select_entity_id"] == select.entity_id


@pytest.mark.parametrize(
    "suffix",
    [
        "grades",
        "period_s_homework",
        "previous_periods",
        "server_status",
        "grades_trimestre_2",
        "evaluations_semestre_1",
        "overall_average_mi_semestre_3",
    ],
)
def test_prefix_from_any_sensor(suffix: str) -> None:
    """Le préfixe est correct même pour un enfant au nom en un seul mot."""
    assert (
        _prefix_from_entity(f"sensor.pronote_robin_{suffix}") == "sensor.pronote_robin_"
    )
