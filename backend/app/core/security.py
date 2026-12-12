import hashlib
import hmac
import secrets

import bcrypt
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error

_argon2_hasher = PasswordHasher(time_cost=4, memory_cost=65536, parallelism=2)


def verify_scrypt_password(password: str, stored_hash: str, salt_hex: str) -> bool:
    """
    Verifies password against Node.js crypto.scryptSync(password, salt, 64).
    Node default params: N=16384, r=8, p=1, keylen=64.
    """
    try:
        salt_bytes = bytes.fromhex(salt_hex)
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt_bytes,
            n=16384,
            r=8,
            p=1,
            dklen=64,
        ).hex()
        return hmac.compare_digest(derived, stored_hash)
    except (ValueError, TypeError):
        return False


def hash_scrypt_password(password: str) -> tuple[str, str]:
    """Generates Node-compatible scrypt salt & hash."""
    salt_bytes = secrets.token_bytes(16)
    salt_hex = salt_bytes.hex()
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt_bytes,
        n=16384,
        r=8,
        p=1,
        dklen=64,
    ).hex()
    return derived, salt_hex


def hash_password_argon2(password: str) -> str:
    """Modern, high-security Argon2id password hash."""
    return str(_argon2_hasher.hash(password))


def verify_password(password: str, password_hash: str, salt: str | None = None) -> bool:
    """
    Dual verifier: supports Argon2id, bcrypt, and historical Node scrypt.
    """
    if password_hash.startswith("$argon2"):
        try:
            return bool(_argon2_hasher.verify(password_hash, password))
        except (Argon2Error, ValueError, TypeError):
            return False

    if password_hash.startswith(("$2b$", "$2a$")):
        try:
            return bool(bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8")))
        except (ValueError, TypeError):
            return False

    if salt:
        return verify_scrypt_password(password, password_hash, salt)

    return False


def generate_session_token() -> str:
    """Generates a secure 64-character hexadecimal session token."""
    return secrets.token_hex(32)
