"""Temporary, single-address, certificate-pinned LAN endpoint. No Web Agent routes on this socket."""
import datetime
import hashlib
import ipaddress
import json
import os
import socket
import ssl
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from mobile26.server import Bridge, Session, Support, INVITE, require, qr
from mobile26.errors import HTTPException

PRIVATE=tuple(map(ipaddress.ip_network,('192.168.0.0/16','10.0.0.0/8','172.16.0.0/12')))

def private(raw):
    try: return any(ipaddress.IPv4Address(raw) in net for net in PRIVATE)
    except ValueError:return False

def interfaces():
    ips=set()
    try:
        import psutil
        for name, addresses in psutil.net_if_addrs().items():
            ips.update(e.address for e in addresses if e.family==socket.AF_INET and private(e.address))
    except (ImportError,OSError):pass
    try:
        ips.update(i[4][0] for i in socket.getaddrinfo(socket.gethostname(),0,socket.AF_INET) if private(i[4][0]))
    except OSError:pass
    return sorted(ips,key=lambda a:(not a.startswith('192.168.'),a))

def context(ip):
    from cryptography import x509
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives import hashes,serialization as ser
    from cryptography.x509.oid import NameOID
    key=ec.generate_private_key(ec.SECP256R1())
    name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Mango Mobile Bridge')])
    now=datetime.datetime.now(datetime.timezone.utc)
    cert=(x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
          .serial_number(x509.random_serial_number()).not_valid_before(now-datetime.timedelta(days=1))
          .not_valid_after(now+datetime.timedelta(days=365))
          .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address(ip))]),critical=False)
          .sign(key,hashes.SHA256()))
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    ctx.options |= ssl.OP_NO_COMPRESSION
    with tempfile.TemporaryDirectory() as tmp:
        pair=Path(tmp)/'identity'
        with pair.open('xb') as f:
            if hasattr(os,'fchmod'):os.fchmod(f.fileno(),0o600)
            f.write(cert.public_bytes(ser.Encoding.PEM))
            f.write(key.private_bytes(ser.Encoding.PEM,ser.PrivateFormat.PKCS8,ser.NoEncryption()))
        ctx.load_cert_chain(str(pair))
    return ctx,cert.fingerprint(hashes.SHA256()).hex()

class Device(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*args):
        pass
    def do_POST(self):
        try:
            h=self.headers
            require(self.path=='/v1/bridge' and h.get('Host')==self.server.host,code=403)
            require(not any(k.lower() in ('origin','referer','transfer-encoding','forwarded')
                            or k.lower().startswith(('sec-fetch-','x-forwarded-')) for k in h),code=403)
            require(h.get_content_type()=='application/json' and len(h.get_all('Content-Length',[]))==1)
            size=int(h.get('Content-Length'))
            require(0<size<=200000,code=413)
            data=json.loads(self.rfile.read(size))
            require(type(data)==dict)
            result=self.server.bridge.device(self.server,data)
            self.reply(200,result)
        except HTTPException as e:self.reply(e.status_code,{})
        except (ValueError,TypeError,RecursionError,OverflowError):self.reply(400,{})
    def reply(self,code,value):
        b=json.dumps(value,ensure_ascii=False,separators=(',',':')).encode()
        self.send_response(code)
        self.send_header('Content-Length',str(len(b)))
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(b)
    def handle_expect_100(self):
        self.send_error(417)
        return False

class Receiver(ThreadingHTTPServer):
    allow_reuse_address=False
    daemon_threads=True
    def __init__(self,ip,owner):
        self.context,self.pin=context(ip)
        self.bridge=owner
        self.slots=threading.BoundedSemaphore(8)
        super().__init__((ip,0),Device)
        self.host='%s:%d'%self.server_address
        self.timeout=.35
    def server_bind(self):
        # No reverse DNS on first contact with a new device.
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        self.socket.bind(self.server_address)
        self.server_address=self.socket.getsockname()
        self.server_name,self.server_port=self.server_address
    def verify_request(self,request,addr):
        return (private(addr[0]) or (self.server_name=='127.0.0.1' and addr[0]=='127.0.0.1')) and self.slots.acquire(False)
    def process_request_thread(self,request,client_address):
        try:
            request.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
            request.settimeout(6)
            with self.context.wrap_socket(request,server_side=True) as tls:
                self.finish_request(tls,client_address)
        except (OSError,ValueError):pass
        finally:
            request.close()
            self.slots.release()
    def run(self):
        try:
            while self.bridge.current(self):self.handle_request()
        finally:
            self.server_close()
            self.bridge.finish(self)

class LocalBridge:
    def __init__(self):
        self.lock=threading.RLock()
        self.changed=threading.Condition(self.lock)
        self.engine=Bridge()
        self.receiver=None
    def current(self,srv):
        with self.lock:
            self.engine.purge()
            return self.receiver is srv and self.engine.room is not None
    def finish(self,srv):
        with self.lock:
            if self.receiver is srv:self.close()
    def close(self):
        with self.lock:
            self.engine.room=None
            self.receiver=None
            self.changed.notify_all()
    def start(self,ip):
        require(type(ip)==str and private(ip),'Укажите частный IPv4 этого компьютера.')
        with self.lock:
            self.engine.purge()
            require(not self.engine.room,'В другом окне уже идёт подключение.',409)
            try:srv=Receiver(ip,self)
            except ImportError as exc:raise HTTPException(503,'Не найден локальный модуль TLS. Распакуйте полный комплект.') from exc
            except OSError as exc:raise HTTPException(409,'Адрес недоступен на этом ПК. Выберите сетевой адаптер.') from exc
            try:
                r=Session(self.engine.clock())
                r.support=Support()
                url='mangobridge://lan/%s/%d/%s/%s'%(ip,srv.server_port,srv.pin,r.invite)
                result=dict(qr=qr(url),token=r.owner,seconds=INVITE,host=srv.host,check=srv.pin[:8].upper())
                self.engine.room=r
                self.receiver=srv
                threading.Thread(target=srv.run,name='Mango local screen',daemon=True).start()
                return result
            except Exception:
                self.close()
                srv.server_close()
                raise
    def device(self,srv,data):
        with self.lock:
            require(self.current(srv),code=410)
            role=self.engine.room.role(data.get('token'))
            op=data.get('op')
            require((role=='invite' and op=='join') or (role=='device' and op in ('poll','stop','help')),code=403)
            data['assistant']=data['analysis']=False
            return self.exchange(data)
    def desktop(self,data):
        with self.lock:
            if data.get('op')=='new':
                require(data.get('approved') is True)
                return self.start(data.get('ip'))
            self.engine.purge()
            require(self.engine.room,'Сеанс завершён. Запросите новый код.',410)
            room=self.engine.room
            require(room.role(data.get('token'))=='owner',code=403)
            if data.get('op')=='status' and data.get('wait') is True and room.state=='live':
                known=data.get('known')
                self.changed.wait_for(lambda:self.engine.room is not room or known!=room.version or not room.frame,timeout=.22)
                require(self.engine.room is room,code=410)
            data['assistant']=data['analysis']=False
            return self.exchange(data)


    def exchange(self,data):
        # Revoke access immediately, even on the third wrong code.
        try:
            return self.engine.exchange(data,'')
        finally:
            self.changed.notify_all()
            if not self.engine.room:self.receiver=None
