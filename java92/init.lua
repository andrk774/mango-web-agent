-- Mango's small NvChad profile. No package manager or network bootstrap.
local runtime = assert(vim.env.MANGO_JAVA_TOOLS)
for _, name in ipairs({"NvChad","ui","base46","volt","nvim-web-devicons","plenary.nvim"}) do
  vim.opt.rtp:prepend(runtime .. "/plugins/" .. name)
end
vim.g.base46_cache = vim.fn.stdpath("cache") .. "/base46/"
vim.g.mapleader = " "
vim.fn.mkdir(vim.g.base46_cache, "p")
require("nvchad.options")
vim.opt.modeline = false
vim.opt.exrc = false
vim.o.clipboard = ""
vim.o.undofile = false
vim.o.swapfile = false
vim.o.tabstop, vim.o.softtabstop, vim.o.shiftwidth = 4, 4, 4
local nv = require("nvconfig")
nv.ui.tabufline.enabled = false
nv.lsp.signature = false
require("base46").load_all_highlights()
dofile(vim.g.base46_cache .. "defaults")
dofile(vim.g.base46_cache .. "statusline")
-- A first-start popup would steal focus from the managed Java buffer.
vim.fn.mkdir(vim.fn.stdpath("data") .. "/nvnotify1", "p")
require("nvchad")
local owned = {}
local function shutdown()
  for id in pairs(owned) do
    local c = vim.lsp.get_client_by_id(id)
    if c then c:stop() end
  end
  vim.wait(2200,function() return next(owned)==nil end,20)
  for id in pairs(owned) do
    local c = vim.lsp.get_client_by_id(id)
    if c then c:stop(true) end
  end
end
vim.api.nvim_create_autocmd("VimLeavePre", {callback = shutdown, once = true})
local function attach(root, workspace)
  local opts = { java = {
    import = {maven={enabled=false},gradle={enabled=false}},
    configuration={updateBuildConfiguration="disabled"},
    autobuild = { enabled=true },
    signatureHelp={enabled=false},
    completion = { enabled = true, maxResults=35, importOrder={"java","javax","org","com"} },
  }}
  local jdt = runtime .. "/jdtls"
  return vim.lsp.start({
    on_init = function(c) owned[c.id]=true end,
    on_exit = function(_,_,id) owned[id]=nil end,
    name = "jdtls", root_dir=root, detached=false,
    cmd={"java","-Xmx384m","-XX:ActiveProcessorCount=2","-Djava.awt.headless=true",
      "-Declipse.application=org.eclipse.jdt.ls.core.id1","-Dosgi.bundles.defaultStartLevel=4",
      "-Declipse.product=org.eclipse.jdt.ls.core.product","-Dosgi.configuration.cascaded=true",
      "--add-modules=ALL-SYSTEM","--add-opens","java.base/java.util=ALL-UNNAMED",
      "--add-opens","java.base/java.lang=ALL-UNNAMED","-jar",vim.fn.glob(jdt.."/plugins/org.eclipse.equinox.launcher_*.jar"),
      "-configuration",workspace.."/config","-data",workspace.."/data"},
    settings=opts,init_options={settings=opts,extendedClientCapabilities={}},
    flags={debounce_text_changes=35},
  })
end
if not vim.env.MANGO_NVM_WORKER then
  vim.api.nvim_create_autocmd("FileType",{pattern="java",callback=function()
    local root=vim.fs.root(0,{"pom.xml","build.gradle","settings.gradle",".git"}) or vim.fn.expand("%:p:h")
    local work=vim.fn.stdpath("cache").."/java/"..vim.fn.sha256(root)
    vim.fn.mkdir(work.."/config","p")
    if vim.fn.filereadable(work.."/config/config.ini")==0 then
      vim.fn.writefile(vim.fn.readfile(runtime.."/jdtls/config_linux/config.ini"),work.."/config/config.ini")
    end
    attach(root,work)
    vim.bo.omnifunc="v:lua.vim.lsp.omnifunc"
    vim.keymap.set("n","<leader>f",vim.lsp.buf.format,{buffer=true})
  end})
end
return attach,shutdown
