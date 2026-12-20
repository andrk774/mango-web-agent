"""Desktop launcher with no persistent server or open network listener."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import threading
from local_weights import offline
import webbrowser
from server import Handler,ThreadingHTTPServer

def main():
    offline()
    with ThreadingHTTPServer(('127.0.0.1',0),Handler) as http:
        url='http://127.0.0.1:'+str(http.server_port)+'/'
        print('\n  Mango Forma 3D  •  1.0\n  '+url+'\n\nОставьте это окно открытым во время работы. Для остановки нажмите Ctrl+C.\n',flush=True)
        threading.Timer(.4,webbrowser.open,args=(url,)).start()
        try:http.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
