"""Request-local authorized image bytes; renderers never fetch arbitrary URLs."""

from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from contextvars import ContextVar

_AUTHORIZED_IMAGES: ContextVar[Mapping[str, bytes] | None] = ContextVar(
    "proposal_images", default=None
)


def authorized_images() -> Mapping[str, bytes] | None:
    return _AUTHORIZED_IMAGES.get()


@contextmanager
def proposal_image_context(images: Mapping[str, bytes]) -> Iterator[None]:
    token = _AUTHORIZED_IMAGES.set(images)
    try:
        yield
    finally:
        _AUTHORIZED_IMAGES.reset(token)
