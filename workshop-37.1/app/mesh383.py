"""One outgoing Mango Messenger link per Hub profile. The browser owns the room key.

Only framed MMS1 ciphertext crosses this bridge. No listener, discovery, log or
persistent queue. The Hub serializes commands under sync.guard; a worker reads
the socket outside that lock. Never replay a send after a disconnect.
"""
import base64
import binascii
import ipaddress
import re
import select
import socket
import struct
import threading
import time
from collections import deque

from project import check

_HEADER = struct.Struct(">4s16sqI12sI")
_MAX = 4608
_IDLE = 35
_RETRY = (1, 3, 7)
_NETWORKS = tuple(map(ipaddress.ip_network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))


def endpoint(value):
    hint = "Введите показанный телефоном локальный IPv4 и порт, например 192.168.1.8:43210."
    check(type(value) is str and re.fullmatch(r"[0-9.]{7,15}:[0-9]{1,5}", value), hint)
    host, port = value.split(":")
    try:
        ip = ipaddress.IPv4Address(host)
    except ValueError:
        raise ValueError(hint) from None
    check(any(ip in net for net in _NETWORKS) and 1024 <= int(port) <= 65535, hint)
    return str(ip), int(port)


def _size(header):
    magic, _, _, hops, _, size = _HEADER.unpack_from(header)
    check(magic == b"MMS1" and hops <= 4 and 17 <= size <= _MAX, "Неверный кадр Mesh.")
    return _HEADER.size + size


def _rate(events):
    now = time.monotonic()
    while events and events[0] <= now - 60:
        events.popleft()
    check(len(events) < 120, "Лимит комнаты — 120 сообщений за минуту.")
    events.append(now)


class Link:
    def __init__(self, owner, address, allowed):
        self.owner, self.address, self.allowed = owner, address, allowed
        self.deadline = time.monotonic() + _IDLE
        self.lock = threading.Lock()
        self.done = threading.Event()
        self.inbox = deque()
        self.received, self.sent = deque(), deque()
        self.number = self.connection = 0
        self.sock = None
        self.state = "connecting"
        self.worker = threading.Thread(target=self.run, daemon=True, name="MangoMesh")

    def active(self):
        return not self.done.is_set() and time.monotonic() < self.deadline and self.allowed()

    def disconnect(self):
        # Caller holds self.lock. Wake up the reader even if the peer is silent.
        if self.sock is not None:
            try:
                self.sock.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            self.sock = None

    def stop(self):
        self.done.set()
        with self.lock:
            self.disconnect()
            self.inbox.clear()
            self.state = "closed"

    def run(self):
        try:
            for delay in (0, *_RETRY):
                if delay:
                    with self.lock:
                        self.state = "retry"
                    if self.done.wait(delay):
                        break
                if not self.active():
                    break
                try:
                    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                        sock.settimeout(4)
                        sock.connect(self.address)
                        sock.settimeout(.5)
                        with self.lock:
                            if not self.active():
                                break
                            self.connection += 1
                            self.sock, self.state = sock, "connected"
                        self.read(sock)
                except OSError:
                    pass
                except ValueError:
                    # Malformed input or full queue: do not redial this peer.
                    break
                finally:
                    with self.lock:
                        self.disconnect()
                if not self.active():
                    break
        finally:
            self.stop()

    def read(self, sock):
        buf = bytearray()
        while self.active() and self.sock is sock:
            if not select.select([sock], [], [], .5)[0]:
                continue
            data = sock.recv(8192)
            if not data:
                return
            buf.extend(data)
            while len(buf) >= _HEADER.size:
                total = _size(buf)
                if len(buf) < total:
                    break
                _rate(self.received)
                encoded = base64.b64encode(buf[:total]).decode("ascii")
                del buf[:total]
                with self.lock:
                    if not self.active():
                        return
                    check(len(self.inbox) < 120)
                    self.number += 1
                    self.inbox.append((self.number, encoded))

    def send(self, frame, connection):
        check(type(frame) is str and len(frame) <= 6208)
        try:
            wire = base64.b64decode(frame, validate=True)
        except (ValueError, binascii.Error):
            raise ValueError("Повреждён кадр Mesh.") from None
        check(len(wire) >= _HEADER.size and _size(wire) == len(wire))
        _, _, issued, hops, _, _ = _HEADER.unpack_from(wire)
        check(hops == 4 and -30000 <= time.time() * 1000 - issued <= 120000)
        with self.lock:
            check(self.active() and self.sock is not None and type(connection) is int
                  and self.connection == connection, "Соединение изменилось. Проверьте связь и повторите отправку.")
            _rate(self.sent)
            try:
                self.sock.sendall(wire)
            except OSError:
                self.disconnect()
                raise ValueError("Отправка не подтверждена. Проверьте связь.") from None
        return {}

    def poll(self, ack):
        with self.lock:
            check(type(ack) is int and 0 <= ack <= self.number)
            while self.inbox and self.inbox[0][0] <= ack:
                self.inbox.popleft()
            self.deadline = time.monotonic() + _IDLE
            return dict(state=self.state, connection=self.connection, frames=list(self.inbox)[:24])


def close(hub):
    link = getattr(hub, "mesh383", None)
    if link:
        link.stop()
        hub.mesh383 = None


def request(hub, d):
    action, owner = d.get("action"), d.get("room")
    check(type(owner) is str and re.fullmatch("[0-9a-f]{32}", owner))
    link = getattr(hub, "mesh383", None)
    if action == "close":
        if link and link.owner == owner:
            close(hub)
        return {}
    if hub.closed or not hub.sync.enabled():
        close(hub)
        raise ValueError("Разрешите домашнюю сеть при обычном запуске Mango.")
    if action == "open":
        check(d.get("approved") is True)
        check(not link or not link.active(), "Комната уже открыта в другой вкладке. Закройте её и повторите.")
        close(hub)
        link = Link(owner, endpoint(d.get("address")), lambda: not hub.closed and hub.sync.enabled())
        hub.mesh383 = link
        link.worker.start()
        return link.poll(0)
    check(link and link.owner == owner and link.active(),
          "Связь закрыта. Заново проверьте адрес, код комнаты и подключение телефона.")
    if action == "send":
        return link.send(d.get("frame"), d.get("connection"))
    check(action == "poll")
    return link.poll(d.get("ack", 0))
