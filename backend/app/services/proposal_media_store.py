"""Private immutable blobs. No public URLs or client-supplied network locations."""

import asyncio
import hashlib
import os
import re
import tempfile
from contextlib import closing
from http import HTTPStatus
from pathlib import Path
from typing import Protocol

from botocore.exceptions import ClientError

from app.services.proposal_brand import STATIC_ROOT

KEY_PATTERN = re.compile(r"^[A-Za-z0-9_/-]+\.[A-Za-z0-9]+$")
MAX_BLOB_BYTES = 15 * 1024 * 1024


def normalize_windows_namespace(value: str) -> str:
    if value.startswith("\\\\?\\UNC\\"):
        return "\\\\" + value[8:]
    if (
        value.startswith("\\\\?\\")
        and len(value) >= len("\\\\?\\C:\\")
        and value[4].isalpha()
        and value[5:7] == ":\\"
    ):
        return value[4:]
    return value


def canonical_private_path(path: Path, *, strict: bool = False) -> Path:
    resolved = path.resolve(strict=strict)
    return Path(normalize_windows_namespace(str(resolved))) if os.name == "nt" else resolved


def validate_media_key(key: str) -> None:
    if not KEY_PATTERN.fullmatch(key) or key.startswith("/"):
        message = "Invalid private media key"
        raise ValueError(message)


def _check_size(content: bytes, limit=MAX_BLOB_BYTES) -> bytes:
    if not content or len(content) > limit:
        message = "Private file exceeds the supported storage size"
        raise ValueError(message)
    return content


class ProposalBlobStore(Protocol):
    async def put(self, key: str, content: bytes, content_type: str) -> None: ...
    async def read(self, key: str) -> bytes: ...


class LocalProposalBlobStore:
    """Root must be a persistent private volume, outside the public static mount."""

    def __init__(self, root: Path, *, max_blob_bytes=MAX_BLOB_BYTES):
        self.max_blob_bytes = max_blob_bytes
        self.root = canonical_private_path(root)
        if self.root.is_relative_to(canonical_private_path(STATIC_ROOT)):
            message = "Proposal originals must be stored outside the public static directory"
            raise ValueError(message)
        self.root.mkdir(parents=True, exist_ok=True)
        self.root = canonical_private_path(self.root, strict=True)

    def _path(self, key: str) -> Path:
        validate_media_key(key)
        # Resolve both sides against the existing directory: Windows may canonicalize
        # a newly created path differently while another upload publishes its file.
        root = canonical_private_path(self.root, strict=True)
        if root.is_relative_to(canonical_private_path(STATIC_ROOT)):
            message = "Proposal originals must remain outside the public static directory"
            raise ValueError(message)
        path = canonical_private_path(root / key)
        if not path.is_relative_to(root):
            message = "Private media key escapes the configured root"
            raise ValueError(message)
        return path

    def _put(self, key: str, content: bytes) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
                temporary = Path(stream.name)
                stream.write(content)
                stream.flush()
                os.fsync(stream.fileno())
            try:
                os.link(temporary, path)
            except FileExistsError:
                if hashlib.sha256(self._read(key)).digest() != hashlib.sha256(content).digest():
                    message = "An immutable media key already contains different bytes"
                    raise ValueError(message) from None
        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)

    async def put(self, key: str, content: bytes, content_type: str) -> None:
        _check_size(content, self.max_blob_bytes)
        await asyncio.to_thread(self._put, key, content)

    def _read(self, key):
        with self._path(key).open("rb") as stream:
            return _check_size(stream.read(self.max_blob_bytes + 1), self.max_blob_bytes)

    async def read(self, key: str) -> bytes:
        return await asyncio.to_thread(self._read, key)


class S3ProposalBlobStore:
    """Dedicated private bucket; authenticated server reads, never public object URLs."""

    def __init__(self, client_factory, bucket: str, *, max_blob_bytes=MAX_BLOB_BYTES):
        if not bucket:
            message = "Configure a dedicated private proposal bucket"
            raise ValueError(message)
        self.client_factory, self.bucket = client_factory, bucket
        self.max_blob_bytes = max_blob_bytes

    def _read(self, key: str) -> bytes:
        with self.client_factory() as client:
            response = client.get_object(Bucket=self.bucket, Key=key)
            with closing(response["Body"]) as stream:
                return _check_size(stream.read(self.max_blob_bytes + 1), self.max_blob_bytes)

    def _put(self, key: str, content: bytes, content_type: str):
        try:
            with self.client_factory() as client:
                client.put_object(
                    Bucket=self.bucket,
                    Key=key,
                    Body=content,
                    ContentType=content_type,
                    IfNoneMatch="*",
                )
        except ClientError as error:
            if (
                error.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
                != HTTPStatus.PRECONDITION_FAILED
            ):
                raise
            if hashlib.sha256(self._read(key)).digest() != hashlib.sha256(content).digest():
                message = "An immutable media key already contains different bytes"
                raise ValueError(message) from error

    async def put(self, key: str, content: bytes, content_type: str) -> None:
        validate_media_key(key)
        _check_size(content, self.max_blob_bytes)
        await asyncio.to_thread(self._put, key, content, content_type)

    async def read(self, key: str) -> bytes:
        validate_media_key(key)
        return await asyncio.to_thread(self._read, key)
