"""Downloadable recipes. The app does not start external processes."""
import json,os,sys
from pathlib import Path
from fastapi.responses import Response
from net import Problem

ROOT=Path(__file__).resolve().parent
BASE='http://127.0.0.1:'+str(int(os.environ.get('MANGO_PORT','3092')))+'/agent/api'
def generate(kind):
    if kind=='n8n':
        return {'name':'Mango · поиск','active':False,'nodes':[
          dict(name='Start',type='n8n-nodes-base.manualTrigger',typeVersion=1,position=[0,0],parameters={}),
          dict(name='Mango',type='n8n-nodes-base.httpRequest',typeVersion=4.2,position=[250,0],
               parameters=dict(method='POST',url=BASE+'/jobs',sendHeaders=True,headerParameters={'parameters':[{'name':'X-Mango','value':'1'}]},
                  sendBody=True,specifyBody='json',jsonBody='{"mode":"search","q":"Mango Web Agent"}'))],
          'connections':{'Start':{'main':[[{'node':'Mango','type':'main','index':0}]]}},'settings':{'executionOrder':'v1'}}
    if kind=='dify':
        return {'openapi':'3.0.3','info':{'title':'Mango Web Agent','version':'4'},'servers':[{'url':BASE}],
          'security':[{'Mango':[]}],'components':{'securitySchemes':{'Mango':{'type':'apiKey','in':'header','name':'X-Mango'}}},
          'paths':{'/jobs':{'post':{'operationId':'startMango','summary':'Start a public web search',
            'requestBody':{'required':True,'content':{'application/json':{'schema':{'type':'object','properties':{'q':{'type':'string'}},'required':['q']}}}},
            'responses':{'200':{'description':'Job with id'}}}},
            '/jobs/{key}':{'get':{'operationId':'getMango','summary':'Read a job',
            'parameters':[{'name':'key','in':'path','required':True,'schema':{'type':'string'}}],
            'responses':{'200':{'description':'Job, state and result'}}}}}}
    if kind in ['claude','ide','code','chatgpt']:
        return {'mcpServers':{'mango':{'command':sys.executable,'args':[str(ROOT/'mango_mcp.py')],
                        'env':{'MANGO_PORT':str(int(os.environ.get('MANGO_PORT','3092')))}}}}
    if kind in ['adk','langchain']:
        start='from langchain_core.tools import tool\n\n@tool\n' if kind=='langchain' else 'from google.adk.tools import FunctionTool\n\n'
        return ('from mango import Mango\n'+start+'def mango_search(query: str) -> dict:\n'
                '    """Search public web pages with the local Mango agent."""\n'
                '    j=Mango().run(mode="search",q=query)\n'
                '    return {"state":j["state"],"sources":j["result"].get("sources",[])}\n'
                +('mango_tool=FunctionTool(func=mango_search)\n' if kind=='adk' else ''))
    raise Problem('Нет такого шаблона.')

def recipe(kind):
    data=generate(kind)
    python=isinstance(data,str)
    return Response(data if python else json.dumps(data,ensure_ascii=False,indent=2),
                    media_type='text/plain' if python else 'application/json',
                    headers={'Content-Disposition':f'attachment; filename=mango-{kind}.'+('py' if python else 'json')})

