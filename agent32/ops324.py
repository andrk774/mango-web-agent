"""Validate immutable order lines and replay stock movements before committing a snapshot."""
import re

SPACES = ('\t\n\v\f\r \xa0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006'
          '\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')


def check(ok):
    if not ok:
        raise ValueError('Invalid procurement snapshot')


def number(value, low=1, high=1_000_000):
    check(type(value) in (int, float) and low <= value <= high and int(value) == value)
    return int(value)


def text(s, maxlen):
    check(type(s) is str and s and s.strip(SPACES) == s and len(s.encode('utf-16-le')) <= maxlen * 2)
    check(not re.search(r'[\x00-\x1f\x7f]', s))
    return re.sub('[' + SPACES + ']+', ' ', s).lower()


def validate(data):
    check(type(data) is dict)
    if not data:
        return
    check(data.keys() == {'orders'} and type(data['orders']) is list and len(data['orders']) <= 2000)
    refs, codes, ids = set(), {}, set()

    def record(row, keys):
        check(type(row) is dict and row.keys() == set(keys.split()))
        rid = row['id']
        check(type(rid) is str and re.fullmatch('[0-9a-f]{24}', rid) and rid not in ids)
        ids.add(rid)
        number(row['time'], 1, 8_640_000_000_000_000)

    for order in data['orders']:
        record(order, 'currency id moves name offers pick qty ref sku time')
        ref = text(order['ref'], 80)
        check(ref not in refs)
        refs.add(ref)
        text(order['sku'], 128)
        name = text(order['name'], 160)
        check(codes.setdefault(order['sku'], name) == name)
        check(order['currency'] in ('RUB', 'UZS', 'USD', 'EUR'))
        demand = number(order['qty'])
        offers = order['offers']
        check(type(offers) is list and 1 <= len(offers) <= 12)
        selected = number(order['pick'], 0, len(offers)-1)
        vendors = set()
        for i, bid in enumerate(offers):
            check(type(bid) is dict and bid.keys() == {'vendor','days','price','pack','shipping'})
            supplier = text(bid['vendor'], 120)
            check(supplier not in vendors)
            vendors.add(supplier)
            number(bid['days'], 0, 3650)
            pack = number(bid['pack'])
            boxes = (demand+pack-1)//pack
            price = number(bid['price'], 1, 10**12)
            check(boxes*price+number(bid['shipping'], 0, 10**12) <= 10**14)
            if i == selected:
                remaining = boxes * pack
        movements = order['moves']
        check(type(movements) is list and len(movements) <= 3000)
        places, documents = {}, set()
        for move in movements:
            record(move, 'id place qty ref time to type')
            kind = move['type']
            check(kind in ('receive','issue','transfer','writeoff','count'))
            key = (kind, text(move['ref'], 80))
            check(key not in documents)
            documents.add(key)
            qty = number(move['qty'], 0 if kind == 'count' else 1, 2_000_000)
            source = text(move['place'], 60)
            old = places.get(source, 0)
            if kind == 'receive':
                remaining -= qty
                check(remaining >= 0)
                places[source] = old+qty
            elif kind == 'count':
                places[source] = qty
            else:
                places[source] = old-qty
            number(places[source], 0, 10**8)
            if kind == 'transfer':
                dest = text(move['to'], 60)
                check(source != dest)
                places[dest] = number(places.get(dest, 0)+qty, 0, 10**8)
            else:
                check(move['to'] == '')
