"""Unit tests for ISBN-13 checksum validation and hyphenated-display
formatting (`app/services/isbn.py`). No database needed — these are pure
functions."""
from __future__ import annotations

from app.services.isbn import format_isbn13, is_valid_isbn13_checksum, normalize_isbn


def test_normalize_isbn_strips_everything_but_digits():
    assert normalize_isbn("978-93-91977-24-5") == "9789391977245"
    assert normalize_isbn("978 93 91977 24 5") == "9789391977245"


def test_valid_isbn13_checksum_accepts_real_catalogue_isbn():
    # செய்யுள் திரட்டு — a real, exact-match ISBN from the catalogue.
    assert is_valid_isbn13_checksum("978-93-91977-08-5") is True
    assert is_valid_isbn13_checksum("9789391977085") is True


def test_valid_isbn13_checksum_rejects_bad_check_digit():
    # "Seasoning of Souls" — real catalogue ISBN with a failing check digit.
    assert is_valid_isbn13_checksum("9789391977567") is False


def test_valid_isbn13_checksum_rejects_wrong_length():
    assert is_valid_isbn13_checksum("97893919772") is False  # 11 digits
    assert is_valid_isbn13_checksum("") is False


def test_format_isbn13_hyphenates_using_real_range_data():
    # Matches the exact hyphenation this book was originally imported with —
    # confirms the range data isn't a guess.
    assert format_isbn13("9789391977085") == "978-93-91977-08-5"
    assert format_isbn13("9788165940072") == "978-81-659-4007-2"


def test_format_isbn13_accepts_already_hyphenated_input():
    assert format_isbn13("978-93-91977-08-5") == "978-93-91977-08-5"


def test_format_isbn13_falls_back_to_plain_digits_when_checksum_invalid():
    # Never fabricates hyphen positions for a number that doesn't verify.
    assert format_isbn13("9789391977567") == "9789391977567"


def test_format_isbn13_none_when_isbn_missing_or_wrong_length():
    assert format_isbn13(None) is None
    assert format_isbn13("") is None
    assert format_isbn13("123") is None
