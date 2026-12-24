import os,sys,subprocess,tempfile,json
from pathlib import Path
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from project import Project
sys.path.insert(0,str(Path(os.environ['B'])/'backend'))
from mango.main import NewTask,Handoff
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)/'local';root.mkdir()
    (root/'example.py').write_text('print(42)\n')
    def git(*args):subprocess.run(['git',*args],cwd=root,check=True,stdout=subprocess.PIPE)
    git('init','-b','main');git('add','example.py');git('-c','user.name=QA','-c','user.email=test@localhost','commit','-m','example');git('remote','add','origin','http://127.0.0.1:3000/qa/demo.git')
    p=Project(root);r=(q/'qa/Example.mreview').read_bytes()
    key=p.review(r)['notes'][0]['id'];p.review(r,[key])
    s=p.load();p.update(s,p.task(s,key),dict(files=['example.py'],criteria='Check output',plan='Test'))
    body=subprocess.check_output(['node',str(q/'qa/handoff.cjs'),str(root)])
    data=Handoff.model_validate_json(body);os.environ['MODEL_PROVIDER']='local'
    task=NewTask.model_validate({**data.task,'repo':data.project.repo,'branch':data.project.branch,'expected_source_sha':data.project.source_sha,'request_id':data.request_id})
    assert task.budget==0 and task.prompt.startswith('['+key+']')
    print('Review -> Workshop -> IDE Git -> Mango Code contract OK')

