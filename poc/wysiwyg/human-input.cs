using System;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public class HumanInput {
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int n);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder text, int count);
  public delegate bool EnumWindowsProc(IntPtr h, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x, y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Explicit, Size=40)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public UNION u; }
  [StructLayout(LayoutKind.Explicit, Size=32)] public struct UNION { [FieldOffset(0)] public MOUSE mi; [FieldOffset(0)] public KEY ki; [FieldOffset(0)] public HARDWARE hi; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSE { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct KEY { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct HARDWARE { public uint msg; public ushort l, h; }
  static uint Mouse(int x,int y,uint flags) {
    INPUT i=new INPUT(); i.type=0; i.u.mi.dx=x*65535/GetSystemMetrics(0); i.u.mi.dy=y*65535/GetSystemMetrics(1);
    i.u.mi.flags=flags|0x8000|0x1; return SendInput(1,new INPUT[]{i},Marshal.SizeOf(i));
  }
  static uint Key(int vk,uint flags) {
    INPUT i=new INPUT(); i.type=1; i.u.ki.vk=(ushort)vk; i.u.ki.flags=flags;
    return SendInput(1,new INPUT[]{i},Marshal.SizeOf(i));
  }
  static string Arg(string[] args,string name) {
    for(int i=1;i<args.Length-1;i++) if(args[i]==name)return args[i+1];
    return "";
  }
  public static int Main(string[] args) {
    string mode=args[0];
    if(mode=="mouse") Console.WriteLine(Mouse(int.Parse(Arg(args,"-X")),int.Parse(Arg(args,"-Y")),uint.Parse(Arg(args,"-Flags"))));
    else if(mode=="key") Console.WriteLine(Key(int.Parse(Arg(args,"-Key")),uint.Parse(Arg(args,"-Flags"))));
    else if(mode=="burst") {
      int key=int.Parse(Arg(args,"-Key")), delay=int.Parse(Arg(args,"-Delay"));
      Key(17,0); Thread.Sleep(delay);
      for(int i=0;i<3;i++){Key(key,0);Thread.Sleep(Math.Min(10,delay));Key(key,2);if(i<2)Thread.Sleep(Math.Max(0,delay-10));}
      Key(17,2);
    }
    else if(mode=="cursor") { POINT p; GetCursorPos(out p); Console.WriteLine(p.x+","+p.y); }
    else if(mode=="drag") {
      int x=int.Parse(Arg(args,"-X")), y=int.Parse(Arg(args,"-Y")); string[] end=Arg(args,"-File").Split(',');
      int bx=int.Parse(end[0]), by=int.Parse(end[1]);
      Mouse(x,y,0); Thread.Sleep(150); Mouse(x,y,2); Thread.Sleep(150);
      for(int i=1;i<=8;i++) { Mouse(x+(bx-x)*i/8,y+(by-y)*i/8,1); Thread.Sleep(40); }
      Mouse(bx,by,4); Thread.Sleep(150);
    } else if(mode=="window") {
      Process p=Process.GetProcesses().Where(n=>n.ProcessName.StartsWith("Markaloo",StringComparison.OrdinalIgnoreCase)).OrderByDescending(n=>n.StartTime).First(n=>n.MainWindowHandle!=IntPtr.Zero);
      IntPtr h=IntPtr.Zero; int area=0;
      EnumWindows((candidate,lParam)=>{ uint pid; GetWindowThreadProcessId(candidate,out pid); if(pid!=(uint)p.Id||!IsWindowVisible(candidate))return true;
        RECT c; GetClientRect(candidate,out c); int size=c.right*c.bottom; var title=new StringBuilder(256); GetWindowText(candidate,title,title.Capacity);
        if(size>area && (title.ToString().Contains("Markaloo")||size>500*400)){h=candidate;area=size;} return true; },IntPtr.Zero);
      if(h==IntPtr.Zero) h=p.MainWindowHandle;
      RECT outer,client; POINT origin=new POINT();
      GetWindowRect(h,out outer); GetClientRect(h,out client); ClientToScreen(h,ref origin);
      Console.WriteLine("{\"handle\":"+h.ToInt64()+",\"pid\":"+p.Id+",\"x\":"+origin.x+",\"y\":"+origin.y+",\"clientWidth\":"+client.right+",\"clientHeight\":"+client.bottom+",\"outerLeft\":"+outer.left+",\"outerTop\":"+outer.top+",\"outerRight\":"+outer.right+",\"outerBottom\":"+outer.bottom+",\"foreground\":"+GetForegroundWindow().ToInt64()+"}");
    } else return 2;
    return 0;
  }
}
