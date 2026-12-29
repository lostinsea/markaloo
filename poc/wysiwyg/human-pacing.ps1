param([string]$Mode,[string]$File,[string]$Text,[int]$Delay=180,[int]$X,[int]$Y,[string]$Key,[int]$Flags=0)
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class PacingWin {
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int n);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h,ref POINT p);
 [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int p);
 [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr h,bool alt);
 [DllImport("user32.dll")] public static extern void keybd_event(byte vk,byte scan,uint flags,IntPtr extra);
 [DllImport("user32.dll")] public static extern bool SetFocus(IntPtr h);
 [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c,string t);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,IntPtr p);
 [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a,uint b,bool attach);
 [DllImport("user32.dll")] public static extern IntPtr GetFocus();
 [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
 [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x; public int y; }
 [StructLayout(LayoutKind.Sequential)] public struct RECT { public int left; public int top; public int right; public int bottom; }
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int cx,int cy,uint flags);
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")] public static extern int GetSystemMetrics(int n);
 [DllImport("user32.dll")] public static extern uint SendInput(uint n,INPUT[] p,int cb);
 [DllImport("user32.dll")] public static extern short VkKeyScan(char c);
 [StructLayout(LayoutKind.Explicit, Size=40)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public MOUSEKEYBDHARDWAREINPUT u; }
 [StructLayout(LayoutKind.Explicit, Size=32)] public struct MOUSEKEYBDHARDWAREINPUT { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; [FieldOffset(0)] public HARDWAREINPUT hi; }
 [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint data; public uint flags; public uint time; public IntPtr extra; }
 [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort vk; public ushort scan; public uint flags; public uint time; public IntPtr extra; }
 [StructLayout(LayoutKind.Sequential)] public struct HARDWAREINPUT { public uint msg; public ushort l; public ushort h; }
 public static void Key(int vk,int flags){var i=new INPUT();i.type=1;i.u.ki.vk=(ushort)vk;i.u.ki.flags=(uint)flags;SendInput(1,new INPUT[]{i},Marshal.SizeOf(i));}
 public static uint Mouse(int x,int y,int flags){var i=new INPUT();i.type=0;i.u.mi.dx=x*65535/GetSystemMetrics(0);i.u.mi.dy=y*65535/GetSystemMetrics(1);i.u.mi.flags=(uint)(flags|0x8000|0x1);return SendInput(1,new INPUT[]{i},Marshal.SizeOf(i));}
}
'@
function Foreground($process) {
 $h=$process.MainWindowHandle
 [void][PacingWin]::ShowWindow($h,9)
 $thread=[PacingWin]::GetWindowThreadProcessId($h,[IntPtr]::Zero)
 $current=[PacingWin]::GetCurrentThreadId()
 if($thread -ne $current){[void][PacingWin]::AttachThreadInput($current,$thread,$true)}
 [void][PacingWin]::AllowSetForegroundWindow(-1)
 for($i=0;$i -lt 8;$i++){
   [PacingWin]::keybd_event(18,0,0,[IntPtr]::Zero)
   [PacingWin]::keybd_event(18,0,2,[IntPtr]::Zero)
   [void][PacingWin]::SetWindowPos($h,[IntPtr]::new(-1),0,0,0,0,3)
   [PacingWin]::SwitchToThisWindow($h,$true)
   [void][PacingWin]::SetForegroundWindow($h)
   [void][PacingWin]::SetFocus($h)
   Start-Sleep -Milliseconds 200
   $f=[PacingWin]::GetForegroundWindow()
   if($f -eq $h){break}
 }
 if($thread -ne $current){[void][PacingWin]::AttachThreadInput($current,$thread,$false)}
 if($f -ne $h){throw "Foreground $f != $h"}
 return $h
}
if($Mode -eq 'start'){
 $p=Start-Process -FilePath 'C:\qa\notepad.exe' -ArgumentList $File -PassThru
 Start-Sleep -Milliseconds 600
 $p.Refresh()
 if(!$p.MainWindowHandle){throw 'Notepad window unavailable'}
 $h=Foreground $p
 Add-Type -AssemblyName System.Windows.Forms
 [System.Windows.Forms.SendKeys]::SendWait('^{END}')
 $p.Id
} elseif($Mode -eq 'type'){
 $p=Get-Process -Name notepad -ErrorAction Stop | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
 [void](Foreground $p)
 Add-Type -AssemblyName System.Windows.Forms
 foreach($c in $Text.ToCharArray()){
   if($c -eq ' '){[System.Windows.Forms.SendKeys]::SendWait(' ')}
   elseif($c -eq '.'){[System.Windows.Forms.SendKeys]::SendWait('.')}
   else {[System.Windows.Forms.SendKeys]::SendWait([string]$c)}
   Start-Sleep -Milliseconds $Delay
 }
 $text=Get-Content $File -Raw -ErrorAction SilentlyContinue
 if($text){$text}
} elseif($Mode -eq 'focus'){
 $p=Get-Process -Name notepad -ErrorAction Stop | Select-Object -First 1
 Foreground $p
} elseif($Mode -eq 'markaloo'){
 $p=Get-Process -ErrorAction Stop | Where-Object { $_.ProcessName -like 'Markaloo*' -and $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
 if(!$p){throw 'Markaloo main window unavailable'}
 [void](Foreground $p)
 $p.Id
} elseif($Mode -eq 'stop'){
 Get-Process -Name notepad -ErrorAction SilentlyContinue | ForEach-Object { $_.Kill(); $_.WaitForExit() }
} elseif($Mode -eq 'mouse'){
 [PacingWin]::Mouse($X,$Y,$Flags)
} elseif($Mode -eq 'drag'){
 $end=$File.Split(','); $bx=[int]$end[0]; $by=[int]$end[1]
 [PacingWin]::Mouse($X,$Y,0); Start-Sleep -Milliseconds 150
 [PacingWin]::Mouse($X,$Y,2); Start-Sleep -Milliseconds 150
 for($i=1;$i -le 8;$i++){
   $nx=[int]($X+($bx-$X)*$i/8); $ny=[int]($Y+($by-$Y)*$i/8)
   [PacingWin]::Mouse($nx,$ny,1); Start-Sleep -Milliseconds 40
 }
 [PacingWin]::Mouse($bx,$by,4); Start-Sleep -Milliseconds 150
} elseif($Mode -eq 'key'){
 $vk=if($Key -match '^\d+$'){[int]$Key}else{[PacingWin]::VkKeyScan([char]$Key) -band 255}
 [PacingWin]::Key($vk,$Flags)
} elseif($Mode -eq 'cursor'){
 $p=New-Object PacingWin+POINT
 [void][PacingWin]::GetCursorPos([ref]$p)
 "$($p.x),$($p.y)"
} elseif($Mode -eq 'window'){
 $p=Get-Process -ErrorAction Stop | Where-Object { $_.ProcessName -like 'Markaloo*' -and $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
 if(!$p){throw 'Markaloo main window unavailable'}
 $h=$p.MainWindowHandle; $outer=New-Object PacingWin+RECT; $client=New-Object PacingWin+RECT; $origin=New-Object PacingWin+POINT
 [void][PacingWin]::GetWindowRect($h,[ref]$outer); [void][PacingWin]::GetClientRect($h,[ref]$client); [void][PacingWin]::ClientToScreen($h,[ref]$origin)
 [ordered]@{handle=[int64]$h;pid=$p.Id;x=$origin.x;y=$origin.y;clientWidth=$client.right;clientHeight=$client.bottom;outerLeft=$outer.left;outerTop=$outer.top;outerRight=$outer.right;outerBottom=$outer.bottom;foreground=[int64][PacingWin]::GetForegroundWindow()} | ConvertTo-Json -Compress
}
