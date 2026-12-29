"""Exercise the scheduler with a test monitor due immediately, no external requests."""
import sys,asyncio,tempfile,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import app
from browser import DEMO
async def main():
 with tempfile.TemporaryDirectory() as tmp:
  app.DB=pathlib.Path(tmp)/'test.sqlite'
  async with app.lifespan(app.app):
   config=app.Command(mode='monitor',urls=[DEMO],cron='*/5 * * * *')
   config.validate_task()
   app.save('monitor',dict(id='test',config=config.model_dump(),active=True,next=app.now()-1,running=False,name='QA'))
   for _ in range(30):
    await asyncio.sleep(1)
    m=app.get('monitor','test')
    if 'job' in m and not m['running']:break
   assert m['status']=='Первый снимок' and m['next']>app.now()
   assert app.get('job',m['job'])['state']=='done'
   print('Scheduler ran a due monitor and calculated the next run OK')
asyncio.run(main())
