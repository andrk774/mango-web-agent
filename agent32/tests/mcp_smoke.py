import asyncio,sys
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
async def test():
 async with stdio_client(StdioServerParameters(command=sys.executable,args=['mango_mcp.py'],env={'MANGO_PORT':__import__('os').getenv('MANGO_PORT','3092')})) as (r,w):
  async with ClientSession(r,w) as c:
   await c.initialize()
   items=(await c.list_tools()).tools
   print('MCP tools',[s.name for s in items]);assert len(items)==44 and any(t.name=='mango_recent' for t in items)
   assert {'mango_skills','prepare_mango_skill','mango_text_tool'} <= {t.name for t in items}
   tools=await c.call_tool('mango_skills',{'query':'local-count'})
   assert not tools.isError and 'local-count' in str(tools)
   prepared=await c.call_tool('prepare_mango_skill',{'skill':'brief','question':'example'})
   assert not prepared.isError and 'example' in str(prepared)
   output=await c.call_tool('mango_text_tool',{'skill':'local-unique','text':'Mango\nMango'})
   assert not output.isError and output.structuredContent['output']=='Mango',output
   result=await c.call_tool('mango_plugins',{})
   assert not result.isError and 'office' in str(result)
   assert (await c.call_tool('mango_render_template',dict(plugin_id='invalid',values={}))).isError
   status=await c.call_tool('integration_status',{})
   assert not status.isError and 'configured' in str(status)
   assert (await c.call_tool('github_open_items',{'repository':'invalid'})).isError
   result=await c.call_tool('web_history',{})
   assert not result.isError
   result=await c.call_tool('propose_workflow',dict(query='Собери таблицу про Blender'))
   assert not result.isError and 'table' in str(result)
   assert not (await c.call_tool('usage',{})).isError
   assert not (await c.call_tool('plan_dataset',{'prompt':'Mango products'})).isError
   if 'start' in sys.argv:
    task=await c.call_tool('run_web_automation',dict(url='https://demo.mango.example/',goal='Найди форматы',navigate=True,expected_text='GLB',capture=True))
    assert not task.isError,task
    jid=task.structuredContent['id']
    wait=await c.call_tool('wait_for_run',dict(job_id=jid))
    assert not wait.isError and wait.structuredContent['state']=='done',wait
    shot=await c.call_tool('get_step_screenshot',dict(job_id=jid,step=1))
    assert not shot.isError and shot.content[0].type=='image',shot
    print('MCP browser, wait and screenshot OK')
    start=await c.call_tool('start_web_task',dict(mode='fetch',urls=['https://demo.mango.example/']))
    assert not start.isError,start
    check=await c.call_tool('web_result',dict(job_id=(start.structuredContent or __import__('json').loads(start.content[0].text))['id'],wait_seconds=10))
    assert not check.isError,check
    result=check.structuredContent or __import__('json').loads(check.content[0].text)
    assert result['state']=='done',check
    assert 'Мастерская Mango' in result['untrusted_content']
    print('MCP fetch and result OK')
    task=await c.call_tool('create_local_report',dict(question='Собери таблицу',urls=['https://demo.mango.example/'],required_text='Forma',output='xlsx'))
    assert not task.isError,task
    wait=await c.call_tool('wait_for_run',dict(job_id=task.structuredContent['id']))
    assert wait.structuredContent['state']=='done',wait
    print('MCP report OK')
asyncio.run(test())
