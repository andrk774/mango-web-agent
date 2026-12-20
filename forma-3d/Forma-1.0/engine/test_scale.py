from unittest import TestCase
import numpy as np
from unwrap import unwrap

class ScaleTests(TestCase):
    def test_small_coordinates(self):
        p={'v':[0,0,0, .00002,0,0, .00002,.00002,0, 0,.00002,0],'f':[0,1,2,0,2,3]}
        uv=unwrap(dict(parts=[p],size=1024,padding=4,mode='secondary'))
        out=uv['parts'][0]
        self.assertEqual(np.array(out['map'])[out['f']].tolist(),p['f'])
        self.assertGreater(uv['coverage'],0)
