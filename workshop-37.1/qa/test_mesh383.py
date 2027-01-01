"""Local transport regression tests. No LAN peers, phone, SDK or database needed."""
import base64
import ipaddress
from pathlib import Path
import socket
import struct
import sys
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import mesh383 as mesh


def frame(extra=b''):
    data = b'X' * 20 + extra
    return struct.pack('>4s16sqI12sI', b'MMS1', b'a'*16, int(time.time()*1000), 4,
                       b'b'*12, len(data)) + data


def wait(condition, timeout=4):
    until = time.monotonic()+timeout
    while time.monotonic() < until:
        value = condition()
        if value:
            return value
        time.sleep(.02)
    raise AssertionError('Timed out waiting for Mesh state')


class Mesh(unittest.TestCase):
    def setUp(self):
        self.lan = True
        self.hub = SimpleNamespace(closed=False, sync=SimpleNamespace(enabled=lambda: self.lan))
        self.room = 'a'*32
        self.addCleanup(mesh.close, self.hub)

    def call(self, action, **data):
        return mesh.request(self.hub, dict(action=action, room=self.room, **data))

    def test_no_implicit_access(self):
        for ip in ('localhost', '127.0.0.1', '0.0.0.0', '169.254.169.254', '192.0.2.20',
                   '10.1.2.03', '10.1.1.1:8080', '10.1.1.1/path', '172.32.0.1', '224.1.1.1'):
            with self.assertRaises(ValueError):
                mesh.endpoint(ip+':54321')
        for port in ('', '-5', '0', '22', '1023', '65536', '6553\n'):
            with self.assertRaises(ValueError):
                mesh.endpoint('10.0.0.7:'+port)
        for host in ('172.16.1.3', '172.31.8.5', '10.8.10.15', '192.168.10.3'):
            self.assertEqual(mesh.endpoint(host+':52100'), (host, 52100))
        with patch.object(socket, 'socket') as sock:
            with self.assertRaises(ValueError):
                self.call('open', address='192.168.1.3:43111', approved=False)
            self.lan = False
            with self.assertRaises(ValueError):
                self.call('open', address='192.168.1.3:43111', approved=True)
            sock.assert_not_called()

    def connect(self):
        # Only the test profile may use loopback. Production accepts RFC 1918 only.
        policy = patch.object(mesh, '_NETWORKS', (ipaddress.ip_network('127.0.0.0/8'),))
        policy.start()
        self.addCleanup(policy.stop)
        retry = patch.object(mesh, '_RETRY', (.1, .15))
        retry.start()
        self.addCleanup(retry.stop)
        self.listener = socket.socket()
        self.addCleanup(self.listener.close)
        self.listener.bind(('127.0.0.1', 0))
        self.listener.listen()
        self.listener.settimeout(4)
        self.address = '127.0.0.1:'+str(self.listener.getsockname()[1])
        self.call('open', address=self.address, approved=True)
        return self.accept(1)

    def accept(self, number):
        remote = self.listener.accept()[0]
        self.addCleanup(remote.close)
        remote.settimeout(3)
        wait(lambda: self.call('poll')['connection'] == number)
        return remote

    def test_frames_and_exclusive_lease(self):
        remote = self.connect()
        one, two = frame(), frame(b'1234')
        remote.sendall(one[:23])
        remote.sendall(one[23:]+two)
        wait(lambda: len(self.call('poll')['frames']) == 2)
        first, second = self.call('poll')['frames']
        self.assertEqual(base64.b64decode(first[1]), one)
        self.assertEqual(base64.b64decode(second[1]), two)
        self.assertEqual(self.call('poll', ack=1)['frames'], [second])
        self.assertEqual(self.call('poll', ack=2)['frames'], [])
        self.room = 'b'*32
        with self.assertRaises(ValueError):
            self.call('open', address=self.address, approved=True)
        with self.assertRaises(ValueError):
            self.call('poll')
        self.call('close')
        self.room = 'a'*32
        for corrupt in (one[:-1], one+b'!', b'HTTP'+one[4:], b'x'*7000, b'', one[:28]+b'\0'*4+one[32:]):
            with self.assertRaises(ValueError):
                self.call('send', frame=base64.b64encode(corrupt).decode(), connection=1)
        self.call('send', frame=first[1], connection=1)
        with remote.makefile('rb') as stream:
            self.assertEqual(stream.read(len(one)), one)

    def test_reconnect_does_not_resend(self):
        self.connect().close()
        remote = self.accept(2)
        with self.assertRaises(ValueError):
            self.call('send', connection=1, frame=base64.b64encode(frame()).decode())
        self.lan = False
        wait(lambda: self.hub.mesh383.done.is_set())
        self.assertEqual(remote.recv(10), b'')
        with self.assertRaises(ValueError):
            self.call('poll')

    def test_bad_header_ends_session(self):
        remote = self.connect()
        remote.sendall(frame()[:44]+b'\xff'*4)
        wait(lambda: self.hub.mesh383.done.is_set())
        with self.assertRaises(ValueError):
            self.call('poll')

    def test_profile_close_clears_encrypted_buffer(self):
        remote = self.connect()
        remote.sendall(frame())
        wait(lambda: self.call('poll')['frames'])
        link = self.hub.mesh383
        self.hub.closed = True
        mesh.close(self.hub)
        link.worker.join(3)
        self.assertFalse(link.worker.is_alive())
        self.assertFalse(link.inbox)
        self.assertEqual(remote.recv(10), b'')
        self.assertIsNone(self.hub.mesh383)

    def test_idle_expiry_after_tab_disappears(self):
        remote = self.connect()
        self.hub.mesh383.deadline = 0
        wait(lambda: self.hub.mesh383.done.is_set())
        self.assertEqual(remote.recv(10), b'')
        with self.assertRaises(ValueError):
            self.call('poll')


if __name__ == '__main__':
    unittest.main()
