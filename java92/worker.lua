-- The only protocol is JSON lines. Neither paths nor commands come from the source buffer.
local api=vim.api
local attach,shutdown=dofile(vim.env.MANGO_NVM_WORKER.."/init.lua")
local root=vim.fn.getcwd().."/project"
local file=root.."/Main.java"
vim.cmd("noautocmd edit "..vim.fn.fnameescape(file))
local buf=api.nvim_get_current_buf()
vim.bo.filetype="java"
vim.bo.cindent=true
vim.bo.autoindent=true
local client
local function current()
  return table.concat(api.nvim_buf_get_lines(buf,0,-1,false),"\n")
end
local function request(method,params)
  local res=client:request_sync("textDocument/"..method,params,12000,buf)
  assert(res and not res.err,"jdtls request failed")
  if res.result and res.result~=vim.NIL then return res.result end
end
local function run(d)
  local lines=vim.split(d.source,"\n",{plain=true})
  if current()~=d.source then api.nvim_buf_set_lines(buf,0,-1,false,lines) end
  local line=assert(lines[d.line+1])
  local off=vim.str_byteindex(line,"utf-16",d.column,false)
  api.nvim_win_set_cursor(0,{d.line+1,off})
  local answer={engine="Neovim "..tostring(vim.version()),theme=require("nvconfig").base46.theme}
  if d.op=="indent" then
    vim.cmd("silent normal! gg=G")
    answer.source=current()
    return answer
  end
  if not client or client:is_stopped() then
    vim.cmd("silent noautocmd write!")
    local id=attach(root,vim.fn.getcwd())
    client=assert(vim.lsp.get_client_by_id(id),"client start")
    assert(vim.wait(40000,function() return client.initialized or client:is_stopped() end,25) and client.initialized,"jdtls startup")
  end
  vim.wait(125,function()return false end,15)
  local doc={uri=vim.uri_from_bufnr(buf)}
  local pos={textDocument=doc,position={line=d.line,character=d.column}}
  answer.lsp=client.name
  if d.op=="format" then
    local edits=request("formatting",{textDocument=doc,options={tabSize=4,insertSpaces=true}})
    if edits then vim.lsp.util.apply_text_edits(edits,buf,client.offset_encoding) end
    answer.source=current()
  elseif d.op=="complete" then
    local res=request("completion",pos) or {}
    local items=res.items or res
    local choices={}
    for _,item in ipairs(items) do
      local e=item.textEdit or {}
      local shared=(res.itemDefaults or {}).editRange or {}
      local r=e.range or e.replace or e.insert or shared.replace or shared.insert
      if not r and shared.start then r=shared end
      if not r then
        local before=line:sub(1,off):match("[%w_$]*$") or ""
        r={start={line=d.line,character=d.column-#before},["end"]={line=d.line,character=d.column}}
      end
      local value=item.insertText or e.newText or item.textEditText or item.label
      if value:find("%$%{?%d") then value=value:match("^([%w_$]+)") or "" end
      if item.kind==2 and not value:find("(",1,true) and line:sub(off+1,off+1)~="(" then
        value=value.."()"
      end
      if #value>0 and not value:find("%$%{?%d") and r and r.start.line==d.line and r["end"].line==d.line then
        table.insert(choices,{label=item.label,value=value,from=r.start.character,to=r["end"].character})
      end
      if #choices>=24 then break end
    end
    answer.choices=choices
  elseif d.op=="hover" then
    local res=request("hover",pos)
    if res then
      answer.help=vim.fn.strcharpart(table.concat(vim.lsp.util.convert_input_to_markdown_lines(res.contents),"\n"),0,8000)
    end
  end
  return answer
end
for s in io.lines() do
  local ok,res=pcall(function()return run(vim.json.decode(s))end)
  if not ok then io.stderr:write(tostring(res).."\n") end
  io.stdout:write(vim.json.encode(ok and res or {failed=true}).."\n")
  io.stdout:flush()
end
shutdown()
