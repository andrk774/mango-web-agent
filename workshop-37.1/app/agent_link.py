import http.client,json,re
def bridge(info):
    port=info.get('port')
    if type(port)!=int or not 1024<=port<=65535 or not re.fullmatch('[a-zA-Z0-9_-]{43}',info.get('token','')):raise ValueError
    host='127.0.0.1:'+str(port)
    c=http.client.HTTPConnection('127.0.0.1',port,timeout=3600 if info.get('op')=='finish' else 60)
    try:
        c.request('POST','/api/torrentgate',json.dumps(info,ensure_ascii=False).encode(),{'Origin':'http://'+host,'Content-Type':'application/json'})
        r=c.getresponse()
        if r.getheader('X-Mango-Torrent')!='37':raise ValueError
        data=json.loads(r.read(6*1024**2))
        return r.status,data
    finally:c.close()
