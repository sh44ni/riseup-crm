"""Unit tests for deterministic AI screening bot signals and pre-LLM spam rules."""

from app.services.lead_signals import (
    _dot_stuffed_gmail,
    _reserved_area_code,
    deterministic_decision,
    extract_signals,
    is_random_token,
)


def test_random_token_detection_catches_fuzzing_and_allows_real_text():
    fuzz_tokens = [
        "KGemhRJddVcOwbGS",
        "xhtHENbuLnMzQ8TFl",
        "dWdgEhNHmkokwmnTdKxslrKP",
        "SJuATXSHqfGrDjAOwWwOo",
        "oVXPUmyCJATGckmpqHXrDga",
        "DAHfsyhGJMluHGJCy",
        "qwrtyplkjhgf",
    ]
    for token in fuzz_tokens:
        assert is_random_token(token), token

    real_inputs = [
        "Brad Frasier",
        "Mingli Chen",
        "Laura Williges",
        "RoofRepair",
        "Need a roof leak inspection in Temecula",
        "Necesito reparar mi techo esta semana",
        "https://drive.google.com/file/d/12345/view",
        "brad.frasier@gmail.com",
    ]
    for sample in real_inputs:
        assert not is_random_token(sample), sample


def test_reserved_area_code_and_dot_stuffed_gmail():
    assert _reserved_area_code("(387) 470-1361")
    assert _reserved_area_code("(933) 369-8849")
    assert _reserved_area_code("(244) 977-3497")
    assert _reserved_area_code("(858) 555-0199")
    assert not _reserved_area_code("(760) 622-1230")
    assert not _reserved_area_code("(505) 620-1120")

    assert _dot_stuffed_gmail("j.o.h.n.d.o.e@gmail.com")
    assert not _dot_stuffed_gmail("brad.frasier@gmail.com")
    assert not _dot_stuffed_gmail("first.m.last@gmail.com")


def test_deterministic_decision_blocks_unambiguous_bots_and_passes_real_leads():
    honeypot_payload = {
        "fullName": "Bot",
        "phone": "7602221111",
        "message": "Hello",
        "website": "https://x.test",
    }
    assert deterministic_decision(honeypot_payload, {}).route == "spam"

    zero_telemetry = {
        "fullName": "Bot",
        "phone": "7602221111",
        "message": "Roof repair",
        "telemetry": {
            "trustedPointerEvents": 0,
            "trustedKeyEvents": 0,
            "focusTransitions": 0,
        },
    }
    assert deterministic_decision(zero_telemetry, {}).route == "spam"

    fuzz_payload = {
        "fullName": "Nmyvc",
        "phone": "(387) 470-1361",
        "message": "KGemhRJddVcOwbGS",
    }
    assert deterministic_decision(fuzz_payload, {}).route == "spam"

    doc_lure = {
        "fullName": "Hernandez",
        "phone": "(505) 620-1120",
        "message": (
            "I shared a detailed document outlining our specific requirements "
            "via an Adobe Acrobat link."
        ),
    }
    assert deterministic_decision(doc_lure, {}).reason_code == "unsolicited_sales"

    clean_samples = [
        {"fullName": "Brad Frasier", "phone": "(858) 234-5678", "message": "Tile leak here."},
        {
            "fullName": "Laura Williges",
            "phone": "(619) 234-5678",
            "message": "Solar detach and reset.",
        },
        {
            "fullName": "Carlos Diaz",
            "phone": "(760) 234-5678",
            "message": "Necesito reparar mi techo.",
        },
        {
            "fullName": "Homeowner",
            "phone": "(505) 620-1120",
            "message": "Shared roof leak photos via SharePoint.",
        },
        {"fullName": "Jane Smith", "phone": "(760) 234-5678", "message": "Call me back please."},
    ]
    for clean in clean_samples:
        sig = extract_signals(clean, clean)
        assert deterministic_decision(clean, {"signals": sig}) is None
