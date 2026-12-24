"""Bind public reader HTTP sockets to an existing Linux tunnel. No VPN keys or process management."""
import os
import json
import re
import socket
import sys
from urllib.request import getproxies

import psutil
from pydantic import BaseModel, ConfigDict, Field
from net import Net, Problem

LABELS = {
    "wireguard": "WireGuard",
    "openvpn": "OpenVPN",
    "openconnect": "OpenConnect",
    "ikev2": "IKEv2/IPsec (XFRM)",
    "sstp": "SSTP",
    "l2tp-ipsec": "L2TP/IPsec",
    "softether": "SoftEther",
    "tailscale": "Tailscale",
    "zerotier": "ZeroTier",
}
NAME = r"^[a-zA-Z0-9_-]{1,15}$"
RECORD = "browser-vpn11"


class Choice(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    device: str = Field(max_length=15, pattern=r"^[a-zA-Z0-9_-]*$")


def inventory():
    if os.getenv("MANGO_CLOUD_BACKUP") == "1" or getproxies().get("https") or getproxies().get("all"):
        return {}, "Сеть сервера управляется Cloud или системным прокси. Выбор туннеля здесь недоступен."
    if sys.platform != "linux" or not hasattr(socket, "SO_BINDTODEVICE"):
        return {}, "Для привязки к VPN нужен Linux с поддержкой SO_BINDTODEVICE."
    try:
        configured = json.loads(os.getenv("MANGO_VPN_DEVICES", "{}"))
        if not isinstance(configured, dict) or not all(
            re.fullmatch(NAME, k) and isinstance(v,str) and v in LABELS for k,v in configured.items()
        ):
            raise ValueError
    except ValueError:
        return {}, "Проверьте MANGO_VPN_DEVICES на сервере."
    devices = {}
    try:
        stats = psutil.net_if_stats()
    except OSError:
        return {}, "Не удалось прочитать состояние сетевых интерфейсов."
    for name,info in stats.items():
        if not info.isup or not re.fullmatch(NAME,name) or name == "lo":
            continue
        if configured:
            if name in configured:
                devices[name] = LABELS[configured[name]]
        elif re.fullmatch(r"wg[0-9]+",name):
            devices[name] = LABELS["wireguard"]
        elif re.fullmatch(r"tun[0-9]+",name):
            devices[name] = "TUN · OpenVPN или OpenConnect"
        elif name == "tailscale0":
            devices[name] = LABELS["tailscale"]
    return devices, "" if devices else "Нет активного VPN-интерфейса. Подключите туннель в системе сервера Mango."


def bind(name, address):
    family,kind,proto,_,_=address
    sock=socket.socket(family,kind,proto)
    try:
        sock.setsockopt(socket.SOL_SOCKET,socket.SO_BINDTODEVICE,name.encode("ascii")+b"\0")
        return sock
    except BaseException:
        sock.close()
        raise


def require(name, probe=False):
    available,reason = inventory()
    if name not in available:
        raise Problem(reason or "Выбранный туннель недоступен. Запросы остановлены.")
    if probe:
        try:
            bind(name,(socket.AF_INET,socket.SOCK_STREAM,0,None,None)).close()
        except OSError:
            raise Problem("Система не разрешила привязку к выбранному VPN.")


class RoutedReader(Net):
    def __init__(self, parent, name):
        super().__init__()
        self.parent,self.device=parent,name

    def factory(self,address):
        return bind(self.device,address)

    async def read(self,*args,**kwargs):
        require(self.device)
        self.allowed=self.parent.allowed
        if not hasattr(self,'http'):
            await self.start(socket_factory=self.factory)
        return await super().read(*args,**kwargs)

    async def close(self):
        if hasattr(self,'http'):
            await super().close()


def restore(net, record):
    name=record.get("device","") if record else ""
    # Keep the saved requirement even when the adapter disappeared during reboot.
    net.reader=RoutedReader(net,name) if name else net


def status(net):
    devices,reason=inventory()
    selected=getattr(net.reader,"device","")
    if selected:
        try:
            require(selected,True)
        except Problem as error:
            reason=str(error)
    return {"devices":devices,"selected":selected,"blocked":bool(selected and reason),
            "reason":reason,"protocols":list(LABELS.values())}

