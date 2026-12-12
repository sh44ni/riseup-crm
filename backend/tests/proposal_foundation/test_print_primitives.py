from app.services.proposal_design import DESIGN_ENV, format_cents, format_duration


def test_untrusted_document_text_is_escaped_inside_print_components():
    primitives = DESIGN_ENV.get_template("primitives.html.j2").module
    attack = '<img src=x onerror="alert(1)">'
    html = str(primitives.heading(attack)) + str(primitives.checklist([{"text": attack}]))
    assert "<img" not in html
    assert "&lt;img" in html


def test_optional_media_and_unapproved_credentials_do_not_create_false_content():
    primitives = DESIGN_ENV.get_template("primitives.html.j2").module
    assert str(primitives.photo("", "Should not display")).strip() == ""
    assert str(primitives.credentials({"approved": False})).strip() == ""


def test_print_labels_preserve_unknown_money_and_partial_year_warranties():
    assert format_cents(None) == "Price needed"
    assert format_cents(0) == "$0.00"
    assert format_cents(99999999999) == "$999,999,999.99"
    assert format_duration(18) == ("18", "MONTHS")
    assert format_duration(24) == ("2", "YEARS")
