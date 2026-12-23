"""Tests for the dashboard YAML generator."""

from __future__ import annotations

from custom_components.pronote_dashboard.dashboard_generator import (
    generate_dashboard_yaml,
)


def test_generate_dashboard_yaml_basic():
    """Test the basic generation of the dashboard YAML."""
    children = [
        {
            "slug": "marie",
            "name": "Marie",
            "prefix": "sensor.pronote_marie_",
            "school": "Lycée Victor Hugo",
        }
    ]
    yaml_content = generate_dashboard_yaml(children)

    # Vérifie que le contenu généré n'est pas vide
    assert yaml_content
    # Vérifie la présence d'éléments clés
    assert "pronote_tab" in yaml_content
    assert "Marie" in yaml_content
    assert "select.pronote_dashboard_enfant" in yaml_content
    assert "sensor.pronote_dashboard_configuration" in yaml_content


def test_generate_dashboard_yaml_multiple_children():
    """Test the generation of the dashboard YAML with multiple children."""
    children = [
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
    yaml_content = generate_dashboard_yaml(children)

    # Vérifie que les deux enfants sont présents
    assert "Marie" in yaml_content
    assert "Luc" in yaml_content
    # Vérifie que les préfixes sont correctement utilisés
    assert "sensor.pronote_marie_" in yaml_content
    assert "sensor.pronote_luc_" in yaml_content
