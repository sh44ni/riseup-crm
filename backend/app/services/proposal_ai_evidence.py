"""Deterministic checks for numeric claims supplied by the operator, never by images."""

import re
from decimal import Decimal

NUMBER = re.compile(r"(?<![\w.])\$?\s*(\d[\d,]*(?:\.\d{1,4})?)\s*([kK])?\s*(%)?")


def require_quote(message: str, quote: str | None) -> str:
    if not quote or " ".join(quote.split()).casefold() not in " ".join(message.split()).casefold():
        error = "Quote the operator's current instruction for this factual or commercial change"
        raise ValueError(error)
    return quote


def require_number(message: str, quote: str | None, value: Decimal, *, percent: bool = False):
    source = require_quote(message, quote)
    values = []
    for number, multiplier, suffix in NUMBER.findall(source):
        if bool(suffix) == percent:
            values.append(Decimal(number.replace(",", "")) * (1000 if multiplier else 1))
    if value not in values:
        error = "This numeric amount was not provided in the quoted operator instruction"
        raise ValueError(error)


def require_discount(message, quote, discount):
    if discount is None:
        require_quote(message, quote)
    elif discount.kind == "fixed":
        require_number(message, quote, Decimal(discount.amountCents) / 100)
    else:
        require_number(message, quote, Decimal(discount.basisPoints) / 100, percent=True)


def require_duration(message, quote, months):
    source = require_quote(message, quote)
    durations = [
        int(number) * (12 if unit.casefold().startswith("year") else 1)
        for number, unit in re.findall(
            r"\b(\d+)\s*[- ]?\s*(years?|months?)\b", source, re.IGNORECASE
        )
    ]
    if months not in durations:
        error = "The warranty duration was not provided in the quoted operator instruction"
        raise ValueError(error)
