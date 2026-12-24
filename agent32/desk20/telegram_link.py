"""Interactive setup is console-only. No account credentials go to the browser."""
import asyncio
import contextlib
import getpass
import json
import os
from pathlib import Path
import re
import secrets
import sys
import tempfile


class UnsafeChannel(Exception):
    pass


def location():
    root=Path(os.environ['LOCALAPPDATA']) if os.name=='nt' else Path.home()/'.local/share'
    return root/'Mango'/'TelegramArchive'


def modules():
    lib=str(Path(__file__).with_name('telegram-libs.zip'))
    if lib not in sys.path:
        sys.path.insert(0,lib)
    import telethon
    return telethon


@contextlib.contextmanager
def exclusive(home):
    """Telethon's local session must be used by a single process."""
    home.mkdir(parents=True,exist_ok=True,mode=0o700)
    with (home/'active.lock').open('a+b') as lock:
        lock.seek(0)
        try:
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError as error:
            raise UnsafeChannel('Подключение занято. Закройте другой локальный сервер Mango.') from error
        yield


def config(home):
    path=home/'profile.json'
    if not path.is_file():
        return None
    data=json.loads(path.read_text(encoding='utf8'))
    if (not re.fullmatch('[0-9a-f]{32}',data['link']) or type(data['channel'])!=int or
            type(data['owner'])!=int or data['owner']<=0 or (data['channel']!=0 if data.get('reader_only') is True else data['channel']<=0)):
        raise ValueError('Некорректный профиль')
    return data


def write_config(home,data):
    with tempfile.NamedTemporaryFile('w',encoding='utf8',dir=home,delete=False) as tmp:
        json.dump(data,tmp)
    os.replace(tmp.name,home/'profile.json')


def client(home,profile,interactive=False):
    return modules().TelegramClient(str(home/'account.session'),profile['api_id'],profile['api_hash'],
        device_model='Mango Desktop',app_version='21',receive_updates=interactive,
        connection_retries=1,request_retries=1,timeout=15,flood_sleep_threshold=0)


async def private_channel(conn,peer):
    """Reject public, shared, linked, disappearing and protected channels."""
    tg=modules()
    info=await conn(tg.functions.channels.GetFullChannelRequest(peer))
    channel=next((p for p in info.chats if p.id==peer.channel_id and isinstance(p,tg.types.Channel)),None)
    details=info.full_chat
    if (not channel or not channel.creator or not channel.broadcast or channel.megagroup
            or channel.username or any(u.active for u in (channel.usernames or []))
            or channel.noforwards or getattr(details,'linked_chat_id',None)
            or getattr(details,'ttl_period',None) or getattr(details,'participants_count',None)!=1):
        raise UnsafeChannel('Нужен ваш закрытый канал только с вами, без группы обсуждения, автоудаления и запрета копирования.')
    return channel


async def setup(home):
    tg=modules()
    import segno
    profile=config(home)
    if profile:
        print('Только чтение каналов. Введите 3 для настройки архива.' if profile.get('reader_only') else 'Уже подключён канал № '+str(profile['channel']))
        choice=input('1 — проверить вход и канал, 2 — завершить этот сеанс Telegram, Enter — выход. ').strip()
        if choice=='3' and profile.get('reader_only'):
            choice='new'
        elif choice not in ('1','2'):
            return
    else:
        choice='new'
        print('Создайте приложение на https://my.telegram.org → API development tools.')
        print('Введите данные только на своём компьютере. Mango хранит их и новый сеанс в личном профиле Windows или Linux.')
        api_id=input('api_id: ').strip()
        api_hash=getpass.getpass('api_hash (ввод скрыт): ').strip()
        if not re.fullmatch('[0-9]{1,10}',api_id) or not re.fullmatch('[a-fA-F0-9]{32}',api_hash):
            print('Проверьте api_id и api_hash.')
            return
        profile=dict(api_id=int(api_id),api_hash=api_hash)
    conn=client(home,profile,True)
    try:
        await conn.connect()
        if choice=='2':
            if input('Завершить только сеанс Mango и отключить синхронизацию? Введите ДА: ').strip()=='ДА':
                if await conn.is_user_authorized() and not await conn.log_out():
                    raise UnsafeChannel('Не удалось завершить сеанс. Проверьте раздел устройств в Telegram.')
                (home/'profile.json').unlink()
                print('Подключение отключено. Архивные копии на диске и в Telegram сохранены.')
            return
        if not await conn.is_user_authorized():
            print('На телефоне откройте Telegram → Настройки → Устройства → Подключить устройство.')
            for _ in range(5):
                qr=await conn.qr_login()
                segno.make(qr.url,error='L',micro=False).terminal(compact=True,border=3)
                try:
                    await qr.wait()
                    break
                except tg.errors.SessionPasswordNeededError:
                    await conn.sign_in(password=getpass.getpass('Пароль двухэтапной проверки Telegram (ввод скрыт): '))
                    break
                except asyncio.TimeoutError:
                    print('Обновляю QR…')
        me=await conn.get_me()
        if not me or me.bot or me.id!=profile.get('owner',me.id):
            raise UnsafeChannel('Проверьте выбранный аккаунт и повторите подключение.')
        print('Личный аккаунт Telegram №',me.id)
        if choice=='1' and profile.get('reader_only'):
            print('Вход проверен. Архив отключён.')
            return
        if choice=='new':
            print('3 — только читать каналы, без архива и отправки файлов.')
            print('Введите 1 для создания закрытого канала «Mango Archive» или 2 для подключения своего канала.')
            option=input('Выбор (Enter — отменить): ').strip()
            if option=='3':
                profile.update(owner=me.id,channel=0,reader_only=True,link=profile.get('link') or secrets.token_hex(16))
                write_config(home,profile)
                print('Готово. Откройте Источники → Добавить → Telegram → Мои подписки.')
                return
            if option=='1':
                result=await conn(tg.functions.channels.CreateChannelRequest('Mango Archive',
                    'Личный файловый архив Mango. Не добавляйте других участников.',broadcast=True))
                peer=await conn.get_input_entity(result.chats[0])
            elif option=='2':
                number=input('Число из ссылки t.me/c/ЧИСЛО/… на запись в вашем закрытом канале: ').strip()
                if not number.isascii() or not number.isdecimal():
                    raise UnsafeChannel('Неверный номер канала.')
                peer=None
                async for dialog in conn.iter_dialogs():
                    if dialog.is_channel and dialog.entity.id==int(number):
                        peer=dialog.input_entity
                        break
                if not peer:
                    raise UnsafeChannel('Такой канал не найден.')
            else:
                return
        else:
            peer=await conn.get_input_entity(tg.types.PeerChannel(profile['channel']))
        channel=await private_channel(conn,peer)
        print('Выбран канал',repr(channel.title),'№',channel.id)
        if choice=='new':
            profile.pop('reader_only',None)
            profile.update(owner=me.id,channel=channel.id,link=profile.get('link') or secrets.token_hex(16))
            write_config(home,profile)
        print('Подключение проверено. Запустите Mango → Рабочий стол → Мой архив → Включить синхронизацию.')
    finally:
        await conn.disconnect()


if __name__=='__main__':
    if os.name!='nt':
        os.umask(0o077)
    try:
        with exclusive(location()):
            asyncio.run(setup(location()))
    except (KeyboardInterrupt,EOFError):
        print('Настройка прервана.')
    except UnsafeChannel as error:
        print(error)
    except Exception as error:
        print('Подключение не завершено. Проверьте сеть и данные приложения.',type(error).__name__)
        sys.exit(1)

