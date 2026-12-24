"""Network-free tests of interface selection and fail-closed routing."""
import json, os, socket, sys, unittest, tempfile
from pathlib import Path
from unittest.mock import patch, Mock, AsyncMock
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app
import vpn11 as vpn
from net import Net, Problem

class Tests(unittest.IsolatedAsyncioTestCase):
    def test_inventory(self):
        available={'wg0':'wireguard','tun0':'openvpn','tun1':'openconnect','xfrm0':'ikev2',
                   'ppp0':'sstp','ppp1':'l2tp-ipsec','tap0':'softether','tailscale0':'tailscale','ztabcd':'zerotier'}
        stats={n:SimpleNamespace(isup=True) for n in [*available,'eth0','lo']}
        with patch.dict(os.environ,{'MANGO_VPN_DEVICES':json.dumps(available),'MANGO_CLOUD_BACKUP':'0'}),patch.object(vpn,'getproxies',return_value={}),patch.object(vpn.psutil,'net_if_stats',return_value=stats):
            self.assertEqual(vpn.inventory()[0],{n:vpn.LABELS[k] for n,k in available.items()})
            stats['tun0'].isup=False
            self.assertNotIn('tun0',vpn.inventory()[0])
            with patch.object(vpn,'getproxies',return_value={'https':'managed'}):
                self.assertFalse(vpn.inventory()[0])
            os.environ['MANGO_CLOUD_BACKUP']='1'
            self.assertFalse(vpn.inventory()[0])
    def test_binding(self):
        with patch.object(vpn.socket,'socket') as make:
            for name in ('wg0','tun0','xfrm0','ppp0','tap0','tailscale0','ztabcd'):
                sock=vpn.bind(name,(socket.AF_INET,socket.SOCK_STREAM,0,None,None))
                sock.setsockopt.assert_called_with(socket.SOL_SOCKET,socket.SO_BINDTODEVICE,name.encode()+b'\0')
            make.return_value.setsockopt.side_effect=PermissionError
            with self.assertRaises(PermissionError):
                vpn.bind('wg0',(socket.AF_INET,socket.SOCK_STREAM,0,None,None))
            make.return_value.close.assert_called_once()
    async def test_no_direct_fallback(self):
        n=Net()
        vpn.restore(n,{'device':'wg0'})
        with patch.object(vpn,'inventory',return_value=({},'Туннель отключён')),patch.object(Net,'read',new=AsyncMock()) as fetch:
            self.assertTrue(vpn.status(n)['blocked'])
            with self.assertRaises(Problem):await n.reader.read('https://example.org/')
            fetch.assert_not_called()
        with patch.object(vpn,'inventory',return_value=({'wg0':'WireGuard'},'')),patch.object(vpn,'bind'),patch.object(Net,'read',new=AsyncMock()) as fetch:
            await n.reader.read('https://example.org/')
            fetch.assert_awaited_once()
            self.assertIs(n.reader.http.connector._socket_factory.__self__,n.reader)
            await n.reader.close()
    async def test_preference(self):
        n=Net()
        with tempfile.TemporaryDirectory() as tmp,patch.object(app,'net',n),patch.object(app,'DB',Path(tmp)/'test.db'),patch.object(vpn,'bind'),patch.object(vpn,'inventory',return_value=({'tun1':'OpenConnect'},'')):
            app.init_db()
            try:
                with self.assertRaises(Problem):await app.vpn_select(vpn.Choice(device='eth0'))
                with patch.dict(app.tabs,{'dummy':object()}):
                    with self.assertRaises(Problem):await app.vpn_select(vpn.Choice(device='tun1'))
                self.assertEqual((await app.vpn_select(vpn.Choice(device='tun1')))['selected'],'tun1')
                other=Net()
                vpn.restore(other,app.get('vpn11',vpn.RECORD))
                self.assertEqual(vpn.status(other)['selected'],'tun1')
                self.assertFalse((await app.vpn_select(vpn.Choice(device='')))['selected'])
                self.assertIs(n.reader,n)
            finally:app.db.close()

if __name__=='__main__':unittest.main()
