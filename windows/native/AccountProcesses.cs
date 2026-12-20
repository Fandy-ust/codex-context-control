using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

static class AccountProcesses {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool QueryFullProcessImageName(IntPtr handle, int flags, StringBuilder name, ref int size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(int access, bool inherit, int pid);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr handle);

    // Only report executable paths. The shared switcher makes all stop decisions.
    static int Main() {
        try {
            Console.OutputEncoding = new UTF8Encoding(false);
            foreach (Process process in Process.GetProcesses()) using (process) {
                string name = process.ProcessName.ToLowerInvariant();
                if (name != "codex" && name != "codex-context" && name != "chatgpt") continue;
                IntPtr handle = OpenProcess(0x1000, false, process.Id);
                if (handle == IntPtr.Zero) return 1;
                try {
                    int size = 32768;
                    var file = new StringBuilder(size);
                    if (!QueryFullProcessImageName(handle, 0, file, ref size)) return 1;
                    Console.WriteLine("{0}\t{1}", process.Id, file);
                } finally { CloseHandle(handle); }
            }
            Console.WriteLine("END");
            return 0;
        } catch { return 1; }
    }
}
