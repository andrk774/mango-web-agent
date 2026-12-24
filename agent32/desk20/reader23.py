# copyright by berlonak
# telegram: @Kilax123
# Derived from https://github.com/berlonak/TelegramArchiveReader/blob/main/tgarchive/importer.py
# Apache-2.0. Mango changes: keep only text/stream/identity helpers, require ijson,
# accept a local file-like stream and ignore personal profile fields.
from __future__ import annotations
import hashlib
from typing import Any, Iterator, BinaryIO
import ijson

def extract_text(value: Any) -> tuple[str, list[dict]]:
    """Telegram text may be a string or mixed rich-text element list."""
    if isinstance(value, str):
        return value, ([{"type": "plain", "text": value}] if value else [])
    if isinstance(value, list):
        segments: list[dict] = []
        for item in value:
            if isinstance(item, str):
                segments.append({"type": "plain", "text": item})
            elif isinstance(item, dict):
                segments.append({"type": str(item.get("type", "plain")), "text": str(item.get("text") or ""),
                                 "href": str(item.get("href") or "")})
        return "".join(x["text"] for x in segments), segments
    return "", []


def stream_events(file: BinaryIO) -> Iterator[tuple[str, dict]]:
    """Yields ('start', metadata), ('message', raw), ('end', {}) per chat.

    Full-account exports: chats.list and left_chats.list; one-chat exports: root messages.
    The ijson parser builds only one message in memory at a time.
    """
    # Streaming parser: top-level account metadata, each chat's direct scalar metadata,
    # and each complete message value are handled without ever building whole chats.
    prefixes = ("chats.list.item", "left_chats.list.item")
    active: str | None = None
    metadata: dict[str, Any] = {}
    builder = None
    depth = 0
    root_meta: dict[str, Any] = {}
    root_started = False
    for prefix, event, value in ijson.parse(file):
        if builder is not None:
            builder.event(event, value)
            if event in ("start_map", "start_array"):
                depth += 1
            elif event in ("end_map", "end_array"):
                depth -= 1
                if depth == 0:
                    yield "message", builder.value
                    builder = None
            continue
        if prefix in prefixes and event == "start_map":
            active, metadata = prefix, {"left_archive": prefix.startswith("left_chats.")}
            continue
        if active and prefix == active + ".messages.item" and event in ("start_map", "start_array"):
            if not metadata.get("_started"):
                metadata["_started"] = True
                yield "start", {k: v for k, v in metadata.items() if not k.startswith("_")}
            builder = ijson.common.ObjectBuilder()
            builder.event(event, value)
            depth = 1
            continue
        if active and prefix == active and event == "end_map":
            if not metadata.get("_started"):
                yield "start", metadata
            yield "end", {}
            active, metadata = None, {}
            continue
        if active and prefix.startswith(active + "."):
            field = prefix[len(active) + 1:]
            if field in {"id", "name", "type", "photo"} and event in ("string", "number", "null"):
                metadata[field] = value
            continue
        if prefix == "messages.item" and event in ("start_map", "start_array"):
            if not root_started:
                root_started = True
                yield "start", root_meta
            builder = ijson.common.ObjectBuilder()
            builder.event(event, value)
            depth = 1
            continue
        if prefix in {"id", "name", "type", "photo"} and event in ("string", "number", "null"):
            root_meta[prefix] = value
        if prefix == "messages" and event == "end_array":
            if not root_started:
                yield "start", root_meta
            yield "end", {}
            root_started = False


def chat_key(meta: dict) -> str:
    kind = str(meta.get("type") or "unknown")
    tid = meta.get("id")
    if tid is not None and tid != "":
        return f"{kind}:{tid}"
    # Only used for malformed/export variants without IDs; collision risk if titles repeat.
    return "unnumbered:" + hashlib.sha256(f"{kind}:{meta.get('name','')}".encode()).hexdigest()[:24]



