"""Optional single-owner Telegram bot. Never launched by Mango itself."""
import asyncio,os,time
import aiohttp
from mango import Mango
import delivery

def reply(message,owner,client):
    if (message.get('chat',{}).get('type')!='private' or str(message['chat'].get('id'))!=owner
        or str(message.get('from',{}).get('id'))!=owner or message.get('from',{}).get('is_bot')
        or abs(time.time()-message.get('date',0))>90):return
    text=message.get('text','').strip()
    if text=='/status':
        state=client.request('state')
        active=sum(j['state'] in ('queued','running','live') for j in state['jobs'])
        return 'Mango работает. Активных задач '+str(active)
    if text.startswith('/find ') and 0<len(text[6:].strip())<=300:
        task=client.run(mode='search',q=text[6:].strip(),limit=4)
        links=task['result'].get('sources',[])
        return '\n\n'.join(x['title'][:110]+'\n'+x['url'][:420] for x in links) or 'Нет результатов.'
    return 'Команды Mango\n/status\n/find поисковая фраза'

async def main():
    owner=delivery.destination('telegram')
    if not owner.isdecimal():raise SystemExit('Нужен числовой ID личного чата.')
    client=Mango()
    offset=0
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=40),trust_env=False) as session:
        while True:
            try:
                async with session.post(delivery.telegram('getUpdates'),json=dict(offset=offset,timeout=25,allowed_updates=['message']),allow_redirects=False) as r:
                    if r.status!=200:raise RuntimeError()
                    updates=(await r.json())['result']
                for update in updates:
                    offset=update['update_id']+1
                    result=await asyncio.to_thread(reply,update.get('message',{}),owner,client)
                    if result:await delivery.transmit('telegram','POST',delivery.telegram('sendMessage'),
                        json=dict(chat_id=owner,text=result,link_preview_options={'is_disabled':True}))
            except Exception:
                print('Бот не получил ответ. Повтор через 10 с.',flush=True)
                await asyncio.sleep(10)
if __name__=='__main__':
    if not delivery.configured('telegram'):raise SystemExit('Настройте переменные Telegram.')
    asyncio.run(main())
