using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace DociumLauncher
{
    internal static class Program
    {
        private class RuntimeInfo
        {
            public string InstanceId = "";
            public int Pid = 0;
            public int Port = 0;
            public string Url = "";
        }

        [STAThread]
        private static int Main(string[] args)
        {
            bool stopOnly = false;
            bool noBrowser = false;
            foreach (string arg in args)
            {
                if (string.Equals(arg, "--stop", StringComparison.OrdinalIgnoreCase)) stopOnly = true;
                if (string.Equals(arg, "--no-browser", StringComparison.OrdinalIgnoreCase)) noBrowser = true;
            }

            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string runtimeDir = Path.Combine(localAppData, "Docium");
            string dataDir = Path.Combine(runtimeDir, "data");
            string logsDir = Path.Combine(runtimeDir, "logs");
            string runtimeJsonPath = Path.Combine(runtimeDir, "runtime.json");

            Directory.CreateDirectory(runtimeDir);
            Directory.CreateDirectory(dataDir);
            Directory.CreateDirectory(logsDir);

            RuntimeInfo existing = ReadRuntimeInfo(runtimeJsonPath);

            if (stopOnly)
            {
                if (existing != null && existing.Pid > 0)
                {
                    if (!RequestGracefulShutdown(existing))
                    {
                        TerminateDociumProcessTree(existing.Pid);
                    }
                    else
                    {
                        WaitForPidExit(existing.Pid, 2500);
                        TerminateDociumProcessTree(existing.Pid);
                    }
                }
                SafeDelete(runtimeJsonPath);
                return 0;
            }

            // 1. Check if a verified Docium instance is already running
            if (existing != null && existing.Pid > 0 && !string.IsNullOrEmpty(existing.Url) && VerifyRunningInstance(existing))
            {
                if (!noBrowser) OpenBrowser(existing.Url);
                return 0;
            }

            // Clean stale runtime file before booting a fresh server
            SafeDelete(runtimeJsonPath);

            // 2. Locate bundled Node.js + server-wrapper.mjs relative to launcher executable
            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            string nodeExe = ResolveNodeBinary(exeDir);
            string wrapperScript = ResolveWrapperScript(exeDir);

            if (string.IsNullOrEmpty(nodeExe) || !File.Exists(wrapperScript))
            {
                MessageBox.Show(
                    "Docium runtime files could not be located.\n\nExpected launcher\\server-wrapper.mjs and Node.js runtime under:\n" + exeDir,
                    "Docium Launcher Error",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return 1;
            }

            string logPath = Path.Combine(logsDir, "server.log");
            string instanceId = Guid.NewGuid().ToString("N");

            // Launch Node cleanly hidden in background with output redirected via cmd wrapper or powershell?
            // Use cmd /c to redirect logs cleanly while keeping CreateNoWindow = true.
            string cmdArgs = string.Format(
                "/c \"\"{0}\" \"{1}\" >> \"{2}\" 2>&1\"",
                nodeExe,
                wrapperScript,
                logPath
            );

            ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", cmdArgs);
            psi.WorkingDirectory = Path.GetDirectoryName(Path.GetDirectoryName(wrapperScript));
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            psi.EnvironmentVariables["NODE_ENV"] = "production";
            psi.EnvironmentVariables["DOCIUM_STORAGE_DIR"] = dataDir;
            psi.EnvironmentVariables["DOCIUM_RUNTIME_DIR"] = runtimeDir;
            psi.EnvironmentVariables["DOCIUM_INSTANCE_ID"] = instanceId;
            psi.EnvironmentVariables["HOSTNAME"] = "127.0.0.1";

            try
            {
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Failed to start Docium local server:\n" + ex.Message,
                    "Docium Launcher Error",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return 1;
            }

            // 3. Wait for verified health check matching our instanceId
            DateTime deadline = DateTime.UtcNow.AddSeconds(30);
            while (DateTime.UtcNow < deadline)
            {
                RuntimeInfo rt = ReadRuntimeInfo(runtimeJsonPath);
                if (rt != null && rt.InstanceId == instanceId && !string.IsNullOrEmpty(rt.Url) && VerifyRunningInstance(rt))
                {
                    if (!noBrowser) OpenBrowser(rt.Url);
                    return 0;
                }
                Thread.Sleep(150);
            }

            MessageBox.Show(
                "Docium server did not become ready within 30 seconds.\nCheck logs at:\n" + logPath,
                "Docium Startup Timeout",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning
            );
            return 1;
        }

        private static string ResolveNodeBinary(string exeDir)
        {
            string[] candidates = new string[]
            {
                Path.Combine(exeDir, "runtime", "node.exe"),
                Path.Combine(exeDir, "node.exe"),
                Path.Combine(exeDir, "..", "runtime", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
                @"D:\Dev_Tools\nodejs\node.exe",
            };
            foreach (string c in candidates)
            {
                if (File.Exists(c)) return Path.GetFullPath(c);
            }
            // Search PATH
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string dir in pathEnv.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(dir)) continue;
                string cand = Path.Combine(dir.Trim(), "node.exe");
                if (File.Exists(cand)) return cand;
            }
            return null;
        }

        private static string ResolveWrapperScript(string exeDir)
        {
            string[] candidates = new string[]
            {
                Path.Combine(exeDir, "launcher", "server-wrapper.mjs"),
                Path.Combine(exeDir, "server-wrapper.mjs"),
                Path.Combine(exeDir, "..", "launcher", "server-wrapper.mjs"),
            };
            foreach (string c in candidates)
            {
                if (File.Exists(c)) return Path.GetFullPath(c);
            }
            return candidates[0];
        }

        private static RuntimeInfo ReadRuntimeInfo(string runtimeJsonPath)
        {
            try
            {
                if (!File.Exists(runtimeJsonPath)) return null;
                string json = File.ReadAllText(runtimeJsonPath, Encoding.UTF8);
                RuntimeInfo info = new RuntimeInfo();
                info.InstanceId = MatchString(json, "instanceId");
                info.Url = MatchString(json, "url");
                int.TryParse(MatchNumber(json, "pid"), out info.Pid);
                int.TryParse(MatchNumber(json, "port"), out info.Port);
                return info;
            }
            catch
            {
                return null;
            }
        }

        private static string MatchString(string json, string key)
        {
            Match m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*\"([^\"]*)\"");
            return m.Success ? m.Groups[1].Value : "";
        }

        private static string MatchNumber(string json, string key)
        {
            Match m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*(\\d+)");
            return m.Success ? m.Groups[1].Value : "0";
        }

        private static bool VerifyRunningInstance(RuntimeInfo info)
        {
            try
            {
                Process proc = Process.GetProcessById(info.Pid);
                if (proc.HasExited) return false;
            }
            catch
            {
                return false;
            }

            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(info.Url.TrimEnd('/') + "/api/health");
                req.Method = "GET";
                req.Timeout = 1500;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    if (res.StatusCode != HttpStatusCode.OK) return false;
                    using (StreamReader reader = new StreamReader(res.GetResponseStream(), Encoding.UTF8))
                    {
                        string body = reader.ReadToEnd();
                        string app = MatchString(body, "app");
                        string inst = MatchString(body, "instanceId");
                        return app == "docium" && (string.IsNullOrEmpty(info.InstanceId) || inst == info.InstanceId);
                    }
                }
            }
            catch
            {
                return false;
            }
        }

        private static bool RequestGracefulShutdown(RuntimeInfo info)
        {
            if (info == null || string.IsNullOrEmpty(info.Url) || string.IsNullOrEmpty(info.InstanceId))
                return false;
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(info.Url.TrimEnd('/') + "/__docium_shutdown");
                req.Method = "POST";
                req.Timeout = 1500;
                req.ContentLength = 0;
                req.Headers.Add("x-docium-instance", info.InstanceId);
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    return res.StatusCode == HttpStatusCode.OK;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void WaitForPidExit(int pid, int maxWaitMs)
        {
            try
            {
                Process proc = Process.GetProcessById(pid);
                if (!proc.HasExited)
                {
                    proc.WaitForExit(maxWaitMs);
                }
            }
            catch
            {
                // Already exited
            }
        }

        private static void TerminateDociumProcessTree(int pid)
        {
            try
            {
                Process proc = Process.GetProcessById(pid);
                if (proc.HasExited) return;
                string name = proc.ProcessName.ToLowerInvariant();
                if (!name.Contains("node") && !name.Contains("cmd")) return;

                ProcessStartInfo killPsi = new ProcessStartInfo("taskkill.exe", "/PID " + pid + " /T /F");
                killPsi.UseShellExecute = false;
                killPsi.CreateNoWindow = true;
                Process kp = Process.Start(killPsi);
                if (kp != null) kp.WaitForExit(4000);
            }
            catch
            {
                // Already exited
            }
        }

        private static void OpenBrowser(string url)
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }

        private static void SafeDelete(string filePath)
        {
            try
            {
                if (File.Exists(filePath)) File.Delete(filePath);
            }
            catch
            {
                // ignore
            }
        }
    }
}

