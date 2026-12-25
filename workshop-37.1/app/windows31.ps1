$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$request=[Console]::In.ReadToEnd() | ConvertFrom-Json
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase
Add-Type -Name Active -Namespace Mango -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();'
$fg=[Mango.Active]::GetForegroundWindow().ToInt64()
$root=[System.Windows.Automation.AutomationElement]::RootElement
$all=[System.Windows.Automation.Condition]::TrueCondition
function Output-Items($rows){
    [Console]::Write((@{ok=$true;items=@($rows)} | ConvertTo-Json -Compress -Depth 4))
}
function Read-Item($el){
    $v=$el.Current
    if($v.IsPassword -or $v.IsOffscreen -or -not $v.IsEnabled){return}
    $name=$v.Name.Trim().Replace('&','')
    if(-not $name -or $name.Length -gt 120 -or $name -match '(?i)password|[0-9]{6}|парол|token|otp|pin code|@'){return}
    return @{label=$name;process=$v.ProcessId;key=($el.GetRuntimeId() -join '.');hwnd=$v.NativeWindowHandle}
}
$rows=@()
foreach($w in $root.FindAll('Children',$all)){
    try{$meta=Read-Item $w}catch{continue}
    if(-not $meta -or $meta.hwnd -eq 0){continue}
    if($request.op -eq 'list'){$rows+=$meta;continue}
    $t=$request.window
    if($meta.key -ceq $t.key -and $meta.hwnd -eq $t.hwnd -and $meta.process -eq $t.process -and $meta.label -ceq $t.label){
        $chosen=$w;break
    }
}
if($request.op -eq 'list'){Output-Items $rows;exit 0}
if(-not $chosen){exit 2}
$condition=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
foreach($el in $chosen.FindAll('Descendants',$condition)){
    try{$meta=Read-Item $el}catch{continue}
    if(-not $meta -or $meta.process -ne $t.process){continue}
    if($request.op -eq 'controls'){$meta.focus=$fg;$rows+=$meta;if($rows.Count -ge 100){break};continue}
    if($meta.key -ceq $request.button.key -and $meta.label -ceq $request.button.label -and $meta.hwnd -eq $request.button.hwnd){
        $hit=$el;break
    }
}
if($request.op -eq 'controls'){Output-Items $rows;exit 0}
if($request.button.focus -ne $fg -or $fg -ne [Mango.Active]::GetForegroundWindow().ToInt64()){exit 2}
if(-not $hit){exit 3}
if($request.op -eq 'guide'){
    Add-Type -AssemblyName System.Windows.Forms,System.Drawing
    Add-Type -ReferencedAssemblies System.Windows.Forms,System.Drawing -TypeDefinition @'
using System.Windows.Forms;
public sealed class ArtexBorder:Form {
 protected override bool ShowWithoutActivation {get{return true;}}
 protected override CreateParams CreateParams {get{var c=base.CreateParams;c.ExStyle|=0x080800A0;return c;}}
}
'@
    $r=$hit.Current.BoundingRectangle
    if($r.IsEmpty -or $r.Width -gt 4000 -or $r.Height -gt 2000){exit 4}
    $f=New-Object ArtexBorder
    $f.FormBorderStyle='None';$f.ShowInTaskbar=$false;$f.TopMost=$true;$f.StartPosition='Manual'
    $f.SetBounds(($r.Left-4),($r.Top-4),($r.Width+8),($r.Height+8))
    $f.BackColor=[Drawing.Color]::Magenta;$f.TransparencyKey=$f.BackColor
    $f.Add_Paint({param($o,$e) $pen=[Drawing.Pen]::new([Drawing.Color]::Orange,4);$e.Graphics.DrawRectangle($pen,2,2,($o.Width-4),($o.Height-4));$pen.Dispose()})
    $f.Show()
    try {for($i=0;$i -lt 60;$i++){
      [Windows.Forms.Application]::DoEvents()
      if($hit.Current.IsOffscreen -or $hit.Current.BoundingRectangle -ne $r){break}
      Start-Sleep -Milliseconds 50
    }}finally{$f.Close();$f.Dispose()}
}elseif($request.op -eq 'invoke'){
    $p=$hit.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
    if($chosen.Current.Name.Trim().Replace('&','') -cne $t.label -or $hit.Current.IsOffscreen -or -not $hit.Current.IsEnabled -or $hit.Current.Name.Trim().Replace('&','') -cne $request.button.label){exit 5}
    if($fg -ne [Mango.Active]::GetForegroundWindow().ToInt64() -or -not $hit.Current.IsEnabled){exit 3}
    $p.Invoke()
}else{exit 6}
Output-Items @()
