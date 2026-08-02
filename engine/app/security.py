from __future__ import annotations

import ipaddress
import re
import socket
from pathlib import Path
from urllib.parse import urlparse


PLATFORM_HOSTS: dict[str, tuple[str, ...]] = {
    "youtube-download": (
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
    ),
    "instagram-download": ("instagram.com", "www.instagram.com"),
    "tiktok-download": (
        "tiktok.com",
        "www.tiktok.com",
        "vm.tiktok.com",
        "vt.tiktok.com",
    ),
    "facebook-download": (
        "facebook.com",
        "www.facebook.com",
        "m.facebook.com",
        "fb.watch",
    ),
    "x-download": ("x.com", "www.x.com", "twitter.com", "www.twitter.com"),
    "vimeo-download": ("vimeo.com", "www.vimeo.com", "player.vimeo.com"),
}

REMOTE_PLATFORM_OPERATIONS = frozenset(PLATFORM_HOSTS)
REMOTE_IMPORT_OPERATIONS = frozenset((*REMOTE_PLATFORM_OPERATIONS, "stream-download"))
FORMAT_ID_PATTERN = re.compile(r"^[A-Za-z0-9._+-]{1,120}$")
SAFE_EXTENSION_PATTERN = re.compile(r"^[a-z0-9]{1,8}$")


def _host_matches(host: str, allowed: tuple[str, ...]) -> bool:
    return any(host == item or host.endswith(f".{item}") for item in allowed)


def validate_platform_url(operation: str, value: str) -> str:
    allowed = PLATFORM_HOSTS.get(operation)
    if not allowed:
        raise ValueError("This platform is not enabled for remote imports.")
    parsed = urlparse(value.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Enter a valid public HTTP or HTTPS media URL.")
    if parsed.username or parsed.password:
        raise ValueError("URLs containing credentials are not accepted.")
    host = parsed.hostname.lower().rstrip(".")
    if not _host_matches(host, allowed):
        raise ValueError("The URL does not match the selected media platform.")
    return parsed._replace(scheme="https", fragment="").geturl()


def validate_remote_media_url(operation: str, value: str) -> str:
    if operation in REMOTE_PLATFORM_OPERATIONS:
        return validate_platform_url(operation, value)
    if operation == "stream-download":
        return validate_public_url(value)
    raise ValueError("This remote media operation is not enabled.")


def _is_public_ip(address: str) -> bool:
    ip = ipaddress.ip_address(address)
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_url(value: str) -> str:
    parsed = urlparse(value.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Enter a valid public HTTP or HTTPS URL.")
    if parsed.username or parsed.password:
        raise ValueError("URLs containing credentials are not accepted.")
    try:
        addresses = {
            item[4][0]
            for item in socket.getaddrinfo(
                parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80)
            )
        }
    except socket.gaierror as error:
        raise ValueError("The remote hostname could not be resolved.") from error
    if not addresses or any(not _is_public_ip(address) for address in addresses):
        raise ValueError("Private, local, reserved, and metadata addresses are blocked.")
    return parsed._replace(fragment="").geturl()


def validate_format_id(value: str) -> str:
    value = value.strip()
    if value.startswith("preset:"):
        preset = value.removeprefix("preset:")
        if preset in {
            "best",
            "2160",
            "1440",
            "1080",
            "720",
            "480",
            "360",
            "audio",
        }:
            return value
    if not FORMAT_ID_PATTERN.fullmatch(value):
        raise ValueError("Choose a format returned by the format inspector.")
    return value


def safe_filename(value: str, fallback: str = "result") -> str:
    name = Path(value).name
    stem = re.sub(r"[^A-Za-z0-9._ -]+", "-", name).strip(" .-")[:160]
    return stem or fallback


def safe_extension(value: str) -> str:
    normalized = value.lower().lstrip(".")
    if not SAFE_EXTENSION_PATTERN.fullmatch(normalized):
        raise ValueError("Unsupported output extension.")
    return normalized
