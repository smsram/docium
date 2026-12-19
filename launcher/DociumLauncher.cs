using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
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

        private class HealthProbeResult
        {
            public bool Reachable = false;
            public int StatusCode = 0;
            public bool IsDocium = false;
            public bool Ok = false;
            public string InstanceId = "";
            public int Pid = 0;
            public string Error = "";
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

            string envRuntimeDir = Environment.GetEnvironmentVariable("DOCIUM_RUNTIME_DIR");
            string envStorageDir = Environment.GetEnvironmentVariable("DOCIUM_STORAGE_DIR");
            string localAppData = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (string.IsNullOrWhiteSpace(localAppData))
            {
                localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            }
            string runtimeDir = !string.IsNullOrWhiteSpace(envRuntimeDir)
                ? Path.GetFullPath(envRuntimeDir.Trim())
                : Path.Combine(localAppData, "Docium");
            string dataDir = !string.IsNullOrWhiteSpace(envStorageDir)
                ? Path.GetFullPath(envStorageDir.Trim())
                : Path.Combine(runtimeDir, "data");
            string logsDir = Path.Combine(runtimeDir, "logs");
            string runtimeJsonPath = Path.Combine(runtimeDir, "runtime.json");
            string lastPortPath = Path.Combine(runtimeDir, "last-port");
            string logPath = Path.Combine(logsDir, "server.log");

            Directory.CreateDirectory(runtimeDir);
            Directory.CreateDirectory(dataDir);
            Directory.CreateDirectory(logsDir);

            string mutexName = @"Local\DociumLauncher_" + ComputeShortHash(runtimeDir.ToLowerInvariant());
            using (Mutex startupMutex = new Mutex(false, mutexName))
            {
                bool acquired = false;
                try
                {
                    // Wait slightly longer than the 90s server startup window so a rapid second launch
                    // (e.g. double-click) waits for the first launch and reuses it cleanly instead of
                    // spawning a competing Node process.
                    acquired = startupMutex.WaitOne(TimeSpan.FromSeconds(105), false);
                }
                catch (AbandonedMutexException)
                {
                    acquired = true;
                }

                if (!acquired)
                {
                    RuntimeInfo raceExisting = ReadRuntimeInfo(runtimeJsonPath);
                    if (raceExisting != null && !string.IsNullOrEmpty(raceExisting.Url))
                    {
                        HealthProbeResult raceProbe = ProbeHealth(raceExisting.Url, 3000);
                        if (raceProbe.IsDocium && raceProbe.Ok)
                        {
                            if (!noBrowser) OpenBrowser(raceExisting.Url);
                            return 0;
                        }
                    }
                    MessageBox.Show(
                        "Another Docium launch is still starting up. Please wait a few seconds and try again.\n\nLogs: " + logPath,
                        "Docium Startup Busy",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning
                    );
                    return 1;
                }

                try
                {
                    RuntimeInfo existing = ReadRuntimeInfo(runtimeJsonPath);

                    if (stopOnly)
                    {
                        StopExistingServers(existing, lastPortPath, runtimeJsonPath);
                        return 0;
                    }

                    // 1. Check if a verified Docium instance is already running
                    if (existing != null && existing.Pid > 0 && !string.IsNullOrEmpty(existing.Url))
                    {
                        HealthProbeResult existingProbe = ProbeHealth(existing.Url, 3000);
                        if (existingProbe.IsDocium && existingProbe.Ok &&
                            (string.IsNullOrEmpty(existing.InstanceId) || existingProbe.InstanceId == existing.InstanceId))
                        {
                            if (!noBrowser) OpenBrowser(existing.Url);
                            return 0;
                        }
                        if (existingProbe.IsDocium && existingProbe.StatusCode >= 500)
                        {
                            // Unhealthy previous server (e.g. locked SQLite or bad state): replace it cleanly
                            StopExistingServers(existing, lastPortPath, runtimeJsonPath);
                        }
                    }

                    // Also check last-port in case runtime.json was deleted while a healthy server is still alive
                    int lastPort = ReadLastPort(lastPortPath);
                    if (lastPort >= 1024 && lastPort <= 65535)
                    {
                        string candidateUrl = "http://127.0.0.1:" + lastPort;
                        HealthProbeResult orphanProbe = ProbeHealth(candidateUrl, 1200);
                        if (orphanProbe.IsDocium && orphanProbe.Ok)
                        {
                            if (!noBrowser) OpenBrowser(candidateUrl);
                            return 0;
                        }
                        if (orphanProbe.IsDocium && orphanProbe.StatusCode >= 500 && !string.IsNullOrEmpty(orphanProbe.InstanceId))
                        {
                            RequestGracefulShutdown(candidateUrl, orphanProbe.InstanceId);
                            if (orphanProbe.Pid > 0)
                            {
                                WaitForPidExit(orphanProbe.Pid, 2500);
                                TerminateDociumProcessTree(orphanProbe.Pid);
                            }
                        }
                    }

                    // Clean stale runtime file before booting a fresh server
                    SafeDelete(runtimeJsonPath);

                    // 2. Locate bundled Node.js (>= 22.13 for node:sqlite) + server-wrapper.mjs
                    string exeDir = AppDomain.CurrentDomain.BaseDirectory;
                    string nodeExe = ResolveNodeBinary(exeDir);
                    string wrapperScript = ResolveWrapperScript(exeDir);

                    if (string.IsNullOrEmpty(nodeExe) || !File.Exists(wrapperScript))
                    {
                        MessageBox.Show(
                            "Docium runtime files could not be located.\n\nExpected launcher\\server-wrapper.mjs and Node.js (>= 22.13) runtime under:\n" + exeDir,
                            "Docium Launcher Error",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error
                        );
                        return 1;
                    }

                    string instanceId = Guid.NewGuid().ToString("N");

                    // Spawn bundled node.exe directly without cmd.exe /c so usernames/paths with spaces
                    // or special characters (&, (), ') never break, and Process.HasExited is tracked accurately.
                    ProcessStartInfo psi = new ProcessStartInfo(nodeExe, "\"" + wrapperScript + "\"");
                    string wrapperDir = Path.GetDirectoryName(wrapperScript);
                    string appRootCandidate = string.Equals(Path.GetFileName(wrapperDir), "launcher", StringComparison.OrdinalIgnoreCase)
                        ? Path.GetDirectoryName(wrapperDir)
                        : wrapperDir;
                    psi.WorkingDirectory = appRootCandidate;
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    psi.EnvironmentVariables["NODE_ENV"] = "production";
                    psi.EnvironmentVariables["DOCIUM_STORAGE_DIR"] = dataDir;
                    psi.EnvironmentVariables["DOCIUM_RUNTIME_DIR"] = runtimeDir;
                    psi.EnvironmentVariables["DOCIUM_INSTANCE_ID"] = instanceId;
                    psi.EnvironmentVariables["DOCIUM_LOG_FILE"] = logPath;
                    psi.EnvironmentVariables["HOSTNAME"] = "127.0.0.1";

                    Process serverProc = null;
                    try
                    {
                        serverProc = Process.Start(psi);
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

                    // 3. Wait up to 90s for cold first-install startup + Defender scan,
                    //    failing fast if the process exits early or returns a backend storage error.
                    DateTime deadline = DateTime.UtcNow.AddSeconds(90);
                    string lastStorageError = "";
                    while (DateTime.UtcNow < deadline)
                    {
                        if (serverProc != null && serverProc.HasExited)
                        {
                            string tail = ReadLogTail(logPath, 10);
                            MessageBox.Show(
                                "Docium server exited unexpectedly (code " + serverProc.ExitCode + ").\n\nLogs: " + logPath +
                                (string.IsNullOrEmpty(tail) ? "" : "\n\nRecent log output:\n" + tail),
                                "Docium Server Error",
                                MessageBoxButtons.OK,
                                MessageBoxIcon.Error
                            );
                            return 1;
                        }

                        RuntimeInfo rt = ReadRuntimeInfo(runtimeJsonPath);
                        if (rt != null && rt.InstanceId == instanceId && !string.IsNullOrEmpty(rt.Url))
                        {
                            HealthProbeResult probe = ProbeHealth(rt.Url, 4000);
                            if (probe.IsDocium && (string.IsNullOrEmpty(rt.InstanceId) || probe.InstanceId == instanceId))
                            {
                                if (probe.Ok)
                                {
                                    if (!noBrowser) OpenBrowser(rt.Url);
                                    return 0;
                                }
                                if (probe.StatusCode >= 500 && !string.IsNullOrEmpty(probe.Error))
                                {
                                    lastStorageError = probe.Error;
                                    break;
                                }
                            }
                        }
                        Thread.Sleep(200);
                    }

                    if (!string.IsNullOrEmpty(lastStorageError))
                    {
                        MessageBox.Show(
                            "Docium backend storage failed to initialize:\n" + lastStorageError + "\n\nCheck logs at:\n" + logPath,
                            "Docium Storage Error",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error
                        );
                        return 1;
                    }

                    string timeoutTail = ReadLogTail(logPath, 8);
                    MessageBox.Show(
                        "Docium server did not become ready within 90 seconds.\nCheck logs at:\n" + logPath +
                        (string.IsNullOrEmpty(timeoutTail) ? "" : "\n\nRecent log output:\n" + timeoutTail),
                        "Docium Startup Timeout",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning
                    );
                    return 1;
                }
                finally
                {
                    if (acquired)
                    {
                        try { startupMutex.ReleaseMutex(); } catch { }
                    }
                }
            }
        }

        private static void StopExistingServers(RuntimeInfo existing, string lastPortPath, string runtimeJsonPath)
        {
            if (existing != null && existing.Pid > 0)
            {
                if (!RequestGracefulShutdown(existing.Url, existing.InstanceId))
                {
                    TerminateDociumProcessTree(existing.Pid);
                }
                else
                {
                    WaitForPidExit(existing.Pid, 4000);
                    TerminateDociumProcessTree(existing.Pid);
                }
            }

            int lastPort = ReadLastPort(lastPortPath);
            if (lastPort >= 1024 && lastPort <= 65535)
            {
                string url = "http://127.0.0.1:" + lastPort;
                HealthProbeResult probe = ProbeHealth(url, 1200);
                if (probe.IsDocium && !string.IsNullOrEmpty(probe.InstanceId))
                {
                    RequestGracefulShutdown(url, probe.InstanceId);
                    if (probe.Pid > 0)
                    {
                        WaitForPidExit(probe.Pid, 2500);
                        TerminateDociumProcessTree(probe.Pid);
                    }
                }
            }
            SafeDelete(runtimeJsonPath);
        }

        private static string ResolveNodeBinary(string exeDir)
        {
            List<string> candidates = new List<string>();
            candidates.Add(Path.Combine(exeDir, "runtime", "node.exe"));
            candidates.Add(Path.Combine(exeDir, "node.exe"));
            candidates.Add(Path.Combine(exeDir, "..", "runtime", "node.exe"));

            string progFilesNode = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
            candidates.Add(progFilesNode);

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string dir in pathEnv.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(dir)) continue;
                candidates.Add(Path.Combine(dir.Trim(), "node.exe"));
            }

            string fallback = null;
            foreach (string c in candidates)
            {
                try
                {
                    string full = Path.GetFullPath(c);
                    if (!File.Exists(full)) continue;
                    if (full.EndsWith(Path.Combine("runtime", "node.exe"), StringComparison.OrdinalIgnoreCase))
                    {
                        return full;
                    }
                    if (IsCompatibleNodeVersion(full))
                    {
                        return full;
                    }
                    if (fallback == null) fallback = full;
                }
                catch
                {
                    // ignore invalid path entries
                }
            }
            return fallback;
        }

        private static bool IsCompatibleNodeVersion(string nodePath)
        {
            try
            {
                FileVersionInfo fvi = FileVersionInfo.GetVersionInfo(nodePath);
                if (fvi.FileMajorPart > 22) return true;
                if (fvi.FileMajorPart == 22 && fvi.FileMinorPart >= 13) return true;
                return false;
            }
            catch
            {
                return true;
            }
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

        private static int ReadLastPort(string lastPortPath)
        {
            try
            {
                if (!File.Exists(lastPortPath)) return 0;
                int p = 0;
                int.TryParse(File.ReadAllText(lastPortPath, Encoding.UTF8).Trim(), out p);
                return p;
            }
            catch
            {
                return 0;
            }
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

        private static bool MatchBool(string json, string key)
        {
            Match m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*(true|false)");
            return m.Success && m.Groups[1].Value == "true";
        }

        private static HealthProbeResult ProbeHealth(string baseUrl, int timeoutMs)
        {
            HealthProbeResult resObj = new HealthProbeResult();
            if (string.IsNullOrEmpty(baseUrl)) return resObj;
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(baseUrl.TrimEnd('/') + "/api/health");
                req.Method = "GET";
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                // Never stall local 127.0.0.1 loopback probes behind Windows WPAD/system proxy resolution
                req.Proxy = null;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    resObj.Reachable = true;
                    resObj.StatusCode = (int)res.StatusCode;
                    using (StreamReader reader = new StreamReader(res.GetResponseStream(), Encoding.UTF8))
                    {
                        string body = reader.ReadToEnd();
                        resObj.IsDocium = MatchString(body, "app") == "docium";
                        resObj.Ok = MatchBool(body, "ok");
                        resObj.InstanceId = MatchString(body, "instanceId");
                        int.TryParse(MatchNumber(body, "pid"), out resObj.Pid);
                        resObj.Error = MatchString(body, "error");
                    }
                }
            }
            catch (WebException ex)
            {
                HttpWebResponse errRes = ex.Response as HttpWebResponse;
                if (errRes != null)
                {
                    resObj.Reachable = true;
                    resObj.StatusCode = (int)errRes.StatusCode;
                    try
                    {
                        using (StreamReader reader = new StreamReader(errRes.GetResponseStream(), Encoding.UTF8))
                        {
                            string body = reader.ReadToEnd();
                            resObj.IsDocium = MatchString(body, "app") == "docium";
                            resObj.Ok = MatchBool(body, "ok");
                            resObj.InstanceId = MatchString(body, "instanceId");
                            int.TryParse(MatchNumber(body, "pid"), out resObj.Pid);
                            resObj.Error = MatchString(body, "error");
                        }
                    }
                    catch { }
                    finally
                    {
                        errRes.Dispose();
                    }
                }
            }
            catch
            {
                // Not reachable yet
            }
            return resObj;
        }

        private static bool RequestGracefulShutdown(string baseUrl, string instanceId)
        {
            if (string.IsNullOrEmpty(baseUrl) || string.IsNullOrEmpty(instanceId))
                return false;
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(baseUrl.TrimEnd('/') + "/__docium_shutdown");
                req.Method = "POST";
                req.Timeout = 1500;
                req.Proxy = null;
                req.ContentLength = 0;
                req.Headers.Add("x-docium-instance", instanceId);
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

        private static string ComputeShortHash(string value)
        {
            using (SHA256 sha = SHA256.Create())
            {
                byte[] bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(value ?? ""));
                StringBuilder sb = new StringBuilder(16);
                for (int i = 0; i < 8 && i < bytes.Length; i++)
                {
                    sb.Append(bytes[i].ToString("x2"));
                }
                return sb.ToString();
            }
        }

        private static string ReadLogTail(string logPath, int maxLines)
        {
            try
            {
                if (!File.Exists(logPath)) return "";
                List<string> lines = new List<string>();
                using (FileStream fs = new FileStream(logPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (StreamReader reader = new StreamReader(fs, Encoding.UTF8))
                {
                    string line;
                    while ((line = reader.ReadLine()) != null)
                    {
                        if (!string.IsNullOrWhiteSpace(line))
                        {
                            lines.Add(line);
                        }
                    }
                }
                int start = Math.Max(0, lines.Count - maxLines);
                StringBuilder sb = new StringBuilder();
                for (int i = start; i < lines.Count; i++)
                {
                    if (sb.Length > 0) sb.AppendLine();
                    sb.Append(lines[i]);
                }
                return sb.ToString();
            }
            catch
            {
                return "";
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
