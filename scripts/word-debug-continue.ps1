# Closes Word's "WebView Stop On Load" dialog, which `npm run start:desktop` raises to
# hold the task pane until a debugger is ready. Connect the debugger to port 9229 first,
# then run this. It exits 1 if the dialog never appears or does not close.
param([int]$TimeoutSeconds = 60)

Add-Type -Namespace ToneForge -Name Win32 -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)]
public static extern System.IntPtr FindWindow(string className, string title);
[DllImport("user32.dll")]
public static extern bool PostMessage(System.IntPtr window, uint message, System.IntPtr wParam, System.IntPtr lParam);
'@

function Find-StopDialog { [ToneForge.Win32]::FindWindow("#32770", "WebView Stop On Load") }

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
while (($dialog = Find-StopDialog) -eq [IntPtr]::Zero) {
    if ((Get-Date) -gt $deadline) { Write-Output "Dialog not found."; exit 1 }
    Start-Sleep -Milliseconds 500
}

# WM_COMMAND with IDOK. Cancel would turn the debugging prompt off for later sessions.
[ToneForge.Win32]::PostMessage($dialog, 0x111, [IntPtr]1, [IntPtr]::Zero) | Out-Null
Start-Sleep -Seconds 1
if ((Find-StopDialog) -ne [IntPtr]::Zero) { Write-Output "Dialog is still open."; exit 1 }
Write-Output "Dialog closed."
