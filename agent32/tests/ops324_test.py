"""Stock invariants and old snapshots at the local storage boundary."""
from copy import deepcopy
import unittest
import suite323


def movement(n, kind, qty, place='A', to=''):
    return {'id':f'{n:024x}', 'time':n, 'type':kind, 'place':place, 'to':to,
            'ref':'Акт '+str(n), 'qty':qty}


def sample():
    return {**suite323.empty(),'ops':{'orders':[{
        'id':'a'*24,'ref':'П-1','time':2,'sku':'00001','name':'Чай','currency':'UZS',
        'qty':101,'offers':[dict(vendor='Б',price=10000,pack=10,days=1,shipping=15000)],'pick':0,
        'moves':[movement(1,'receive',96),movement(2,'receive',14),
                 movement(3,'transfer',40,to='B'),movement(4,'issue',2,place='B'),
                 movement(5,'count',29,place='B'),movement(6,'writeoff',2)]
    }]}}


class Procurement(unittest.TestCase):
    def test_legacy_and_new(self):
        for d in [suite323.empty(),{**suite323.empty(),'ops':{}},sample()]:
            self.assertEqual(d,suite323.validate(deepcopy(d)))

    def test_bad_orders(self):
        for field,v in [('currency','ABC'),('qty',0),('pick',1),('id',False),('sku',''),
                        ('offers',[]),('qty',1.1),('qty',True),('offers',None)]:
            with self.subTest(field=field):
                d=sample()
                d['ops']['orders'][0][field]=v
                with self.assertRaises(ValueError):suite323.validate(d)

    def test_conflicts_and_balances(self):
        for extra in [movement(7,'issue',30,'b'),movement(7,'receive',1),
                      movement(7,'issue',69),movement(7,'writeoff',0),
                      movement(7,'transfer',1,to='a'),movement(7,'invalid',1),
                      movement(7,'issue',1,'C'),movement(1,'count',0),
                      dict(movement(7,'issue',1),ref='АКТ  4')]:
            d=sample()
            d['ops']['orders'][0]['moves'].append(extra)
            with self.subTest(extra=extra),self.assertRaises(ValueError):suite323.validate(d)

    def test_unique_reference(self):
        d=sample()
        first=d['ops']['orders'][0]
        d['ops']['orders'].append(dict(first,id='b'*24,moves=[],ref='п-1'))
        with self.assertRaises(ValueError):suite323.validate(d)

    def test_packs_and_money(self):
        for change in [dict(price=-1),dict(shipping=-1),dict(pack=0),dict(days=-5),
                       dict(pack=1,price=10**12),dict(vendor='   ')]:
            d=sample()
            order=d['ops']['orders'][0]
            order['moves']=[]
            order['offers'][0].update(change)
            with self.assertRaises(ValueError):suite323.validate(d)
