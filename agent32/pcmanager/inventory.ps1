$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$os=Get-CimInstance Win32_OperatingSystem
$pc=Get-CimInstance Win32_ComputerSystem
$cpu=Get-CimInstance Win32_Processor | Select-Object -First 1
$startup=$null
try { $startup=@(Get-CimInstance Win32_StartupCommand).Count } catch {}
$drivers=@{}
foreach($item in (Get-CimInstance Win32_PnPSignedDriver)) {
 if ($item.DeviceID) { $drivers[$item.DeviceID]=$item }
}
$devices=@(Get-CimInstance Win32_PnPEntity -Filter 'Present = TRUE' | Where-Object { $_.PNPDeviceID })
$rows=@(foreach($d in $devices){
 $p=$drivers[$d.PNPDeviceID]
 $date=''
 if ($p.DriverDate -is [datetime]) { $date=$p.DriverDate.ToString('yyyy-MM-dd') }
 [ordered]@{name=[string]$d.Name;class=[string]$d.PNPClass;vendor=[string]$p.DriverProviderName;version=[string]$p.DriverVersion;date=$date;code=$d.ConfigManagerErrorCode;signed=$p.IsSigned;inf=[string]$p.InfName}
})
$drives=@(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Where-Object {$_.Size -gt 0} | ForEach-Object {
 [ordered]@{letter=$_.DeviceID;size=[uint64]$_.Size;free=[uint64]$_.FreeSpace}
})
[ordered]@{os="$($os.Caption) $($os.OSArchitecture) $($os.BuildNumber)";maker=$pc.Manufacturer;model=$pc.Model;cpu=$cpu.Name;load=$cpu.LoadPercentage;total=([uint64]$os.TotalVisibleMemorySize * 1024);free=([uint64]$os.FreePhysicalMemory * 1024);hours=[int]((Get-Date)-$os.LastBootUpTime).TotalHours;startup=$startup;drives=$drives;devices=$rows;ids=@($devices | ForEach-Object { $_.PNPDeviceID })} | ConvertTo-Json -Depth 5 -Compress
