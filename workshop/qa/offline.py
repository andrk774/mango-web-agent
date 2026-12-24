import hashlib,shutil,sys,tempfile,unittest,threading,os
from pathlib import Path
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
class Offline(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory();self.addCleanup(temp.cleanup)
        self.r=Path(temp.name)/'project';shutil.copytree(q/'demo',self.r)
        self.p=Project(self.r);self.app=Workshop(self.p)
        self.i=self.go('create',title='UI')['id']
        self.go('save',files=['index.html','list.csv'],token=self.t()['token'],plan='check',criteria='responsive')
    def go(self,op,**d):
        return self.app.dispatch(self.app.key,op,dump(dict({'id':self.i} if hasattr(self,'i') else {},**d)))
    def t(self):return self.go('state')['tasks'][self.i]
    def test_copy_path(self):
        other=self.r.parent/'new';shutil.copytree(self.r,other)
        p=Project(other);self.assertEqual(p.load()['id'],self.p.load()['id'])
        for f in ('../other.txt','/etc/hosts','C:/outside.txt','.env','.mango35/state.json','private.key','tokens.csv'):
            self.assertRaises(ValueError,p.file,f)
        if os.name!='nt':
            (other/'alias.html').symlink_to(self.r/'index.html')
            self.assertRaises(ValueError,p.file,'alias.html')
    def test_nonce(self):
        def prep():return self.go('prepare',action='test')['nonce']
        n=prep();self.go('stop');self.assertRaises(ValueError,self.go,'run',nonce=n)
        n=prep();self.go('run',nonce=n);self.assertRaises(ValueError,self.go,'run',nonce=n)
        n=prep();self.go('save',plan='new plan',token=self.t()['token'])
        self.assertRaises(ValueError,self.go,'run',nonce=n)
        n=prep();self.app.pending[n]['until']=0;self.assertRaises(ValueError,self.go,'run',nonce=n)
    def test_revision(self):
        n=self.go('prepare',action='test')['nonce'];self.go('run',nonce=n)
        self.go('verify',proof='ok');self.assertEqual(self.t()['status'],'verified')
        (self.r/'index.html').write_text('<b>new</b>')
        self.assertTrue(self.t()['stale']);self.assertRaises(ValueError,self.go,'verify',proof='old')
    def test_patch(self):
        patch={f:{'from':self.go('read',name=f)['hash'],'body':'new'} for f in self.t()['files']}
        n=self.go('prepare',action='patch',files=patch)['nonce'];self.go('run',nonce=n)
        (self.r/'list.csv').write_text('manual')
        n=self.go('prepare',action='undo')['nonce'];r=self.go('run',nonce=n)
        self.assertEqual(r,dict(conflicts=['list.csv'],changed=1))
        self.assertEqual((self.r/'list.csv').read_text(),'manual')
        self.assertEqual((self.r/'index.html').read_bytes(),(q/'demo/index.html').read_bytes())
    def test_skill_search(self):
        raw='# Example\r\nhttps://example.invalid'
        preview=self.go('skill',raw=raw);self.assertTrue(preview['warning'])
        self.assertRaises(ValueError,self.go,'skill',raw=raw+' changed',accept=preview['accept'])
        self.go('skill',raw=raw,accept=preview['accept'])
        self.go('save',ocr='Galapagos',token=self.t()['token'])
        self.assertEqual(self.go('search',q='Galapagos')[0][0],'@'+self.i)
        self.assertEqual(self.go('search',q='крыше')[0][0],'index.html')
        self.assertEqual(self.go('search',q='missing'),[])
    def test_integrity(self):
        raw=(q/'qa/Example.mreview').read_bytes()
        self.assertRaises(ValueError,self.p.review,raw.replace(b'"version":1',b'"version":2'))
        self.assertEqual(self.p.review(raw)['notes'][0]['page'],'Мобильная версия')
    def test_csv_and_report(self):
        (self.r/'list.csv').write_text('A,B\n=HARM,12\n')
        self.assertIn("'=HARM",self.go('compare').decode())
        self.go('save',title='<script>alert(1)</script>',token=self.t()['token'])
        self.assertNotIn(b'<script>',self.go('report'))
        self.assertIn(b'./index.html',self.go('report'))
    def test_comments_and_conflicts(self):
        a=json.loads(self.go('export'));a['fields']['plan']='new';a['comments'][uid()]='test comment'
        self.go('merge',data=a);self.go('merge',data=a)
        self.assertEqual(len(self.t()['comments']),2);self.assertEqual(self.t()['plan'],'check')
    def test_no_implicit_actions(self):
        self.assertRaises(ValueError,self.go,'prepare',action='ask',q='hi')
        self.assertRaises(ValueError,self.go,'prepare',action='cmd')
        self.assertFalse(static_test(('broken.py','for :'))['ok'])
        self.assertRaises(ValueError,self.go,'prepare',action='before')
    def test_owner_permissions(self):
        for role in ['read','comment','edit']:
            key=self.go('invite',role=role)['key']
            self.assertRaises(ValueError,self.app.dispatch,key,'run',dump({}))
            self.go('revoke',key=key[-10:]);self.assertRaises(ValueError,self.app.dispatch,key,'state',dump({}))
if __name__=='__main__':unittest.main(verbosity=2)
