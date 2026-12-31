"""Constants for Pronote Dashboard."""

from __future__ import annotations

DOMAIN = "pronote_dashboard"
VERSION = "3.0.0"

CONF_CHILDREN = "children"
CONF_SLUG = "slug"
CONF_NAME = "name"
CONF_PREFIX = "prefix"
CONF_SCHOOL = "school"

# Entity keys (translation / unique_id suffix)
SELECT_CHILD = "child"
SENSOR_CONFIG = "config"

# Lovelace dashboard url_path (sidebar)
DASHBOARD_URL_PATH = "pronote-dashboard"

ATTR_CHILDREN = "children"
ATTR_SELECTED_SLUG = "selected_slug"
ATTR_SELECT_ENTITY_ID = "select_entity_id"
ATTR_CONFIG_ENTITY_ID = "config_entity_id"

# Sensors used by the premium dashboard (kept lean for triggers_update)
# Period-specific grades/averages are discovered dynamically via Object.keys(states)
CORE_SENSOR_SUFFIXES: tuple[str, ...] = (
    "today_s_timetable",
    "tomorrow_s_timetable",
    "next_day_s_timetable",
    "period_s_timetable",
    "grades",
    "averages",
    "overall_average",
    "evaluations",
    "absences",
    "delays",
    "punishments",
    "menus",
    "information_and_surveys",
    "class",
    "current_period",
    "homework",
    "period_s_homework",
    "next_alarm",
    "discussions",
)

# Known suffixes for prefix derivation from any Pronote sensor entity_id
KNOWN_SENSOR_SUFFIXES: tuple[str, ...] = CORE_SENSOR_SUFFIXES + (
    "overall_average_trimestre_1",
    "overall_average_trimestre_2",
    "overall_average_semestre_1",
    "grades_trimestre_1",
    "grades_trimestre_2",
    "grades_semestre_1",
    "averages_trimestre_1",
    "averages_trimestre_2",
    "averages_semestre_1",
    "timetable_ical_url",
    "previous_periods",
    "active_periods",
    "periods",
    "server_status",
    "pronote_version",
)
