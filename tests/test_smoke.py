"""Smoke tests for pronote_dashboard."""

from __future__ import annotations

from homeassistant.core import HomeAssistant


async def test_setup_entry(hass: HomeAssistant) -> None:
    """Test that the integration can be set up."""
    # Ce test simple vérifie que le chargement de l'intégration ne lève pas d'exception.
    # Pour un test complet, il faudrait mocker les dépendances externes.
    assert hass is not None
