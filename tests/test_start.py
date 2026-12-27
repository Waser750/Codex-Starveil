"""Offline tests. No app launch, process discovery, or socket access."""

from contextlib import redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import start as api

EXE = Path("/Store/OpenAI.Codex_1_x64__2p2nqsd0c76g0/app/ChatGPT.exe")
PORT = 50101
FLAGS = ["--user-data-dir=/sample", "--remote-debugging-address=127.0.0.1",
         f"--remote-debugging-port={PORT}"]
PAGE = {"type": "page", "url": "app://-/index.html?restoreLastRoute=1",
        "id": "A" * 32, "webSocketDebuggerUrl": f"ws://localhost:{PORT}/devtools/page/" + "A" * 32}


def desktop():
    proc = Mock(pid=51)
    proc.create_time.return_value = 30.0
    proc.exe.return_value = str(EXE)
    proc.cmdline.return_value = list(FLAGS)
    proc.is_running.return_value = True
    return api.Desktop(proc, 30.0, EXE, FLAGS[0], PORT)


class LauncherTests(unittest.TestCase):
    @patch.object(api, "launch")
    @patch.object(api, "installation")
    @patch.object(api, "bundle")
    def test_check_is_read_only(self, bundle, installation, launch):
        with redirect_stdout(StringIO()):
            self.assertEqual(api.main(["--check"]), 0)
        bundle.assert_called_once()
        installation.assert_called_once()
        launch.assert_not_called()

    @patch.object(api, "assets", return_value=[1, 2])
    @patch.object(Path, "read_bytes", return_value=b"\xff\xd8\xffABC\xff\xd9")
    @patch.object(Path, "read_text", return_value="async function starfield(){return true}")
    def test_bundle_rejects_partial_files(self, source, jpg, assets):
        self.assertIn("data:image/jpeg;base64,", api.bundle())
        jpg.return_value = b"\xff\xd8\xff"
        with self.assertRaises(ValueError):
            api.bundle()
        jpg.return_value += b"\xff\xd9"
        source.return_value = "async function starfield(){"
        with self.assertRaises(ValueError):
            api.bundle()

    @patch.object(api, "package_paths")
    @patch.object(Path, "is_symlink", return_value=False)
    @patch.object(Path, "is_file", return_value=True)
    @patch.object(api.sys, "platform", "win32")
    def test_unique_registered_installation(self, is_file, symlink, paths):
        with patch.dict(os.environ, {"APPDATA": str(Path.cwd()), "CODEX_ELECTRON_USER_DATA_PATH": ""}):
            paths.return_value = [Path.cwd()]
            exe, profile = api.installation()
            self.assertEqual(exe, Path.cwd() / "app" / "ChatGPT.exe")
            self.assertEqual(profile, "--user-data-dir=" + str(Path.cwd() / "Codex/web/Codex"))
            paths.return_value = [Path.cwd(), Path.cwd() / "second"]
            with self.assertRaises(RuntimeError):
                api.installation()

    @patch.object(api.psutil, "process_iter")
    @patch.object(api.subprocess, "Popen")
    @patch.object(api.socket, "socket")
    def test_active_instance_never_touched(self, sock, launch, processes):
        proc = desktop().proc
        proc.info = {"name": EXE.name}
        processes.return_value = [proc]
        with self.assertRaises(RuntimeError):
            api.launch(EXE, FLAGS[0])
        launch.assert_not_called()
        sock.assert_not_called()

    @patch.object(api.psutil, "net_connections")
    def test_listener_ownership(self, listeners):
        app = desktop()
        local = SimpleNamespace(status="LISTEN", pid=51,
                                laddr=SimpleNamespace(ip="127.0.0.1", port=PORT))
        listeners.return_value = []
        self.assertFalse(app.owns_listener())
        listeners.return_value = [local]
        self.assertTrue(app.owns_listener())
        for pid, host in [(52, "127.0.0.1"), (51, "0.0.0.0"), (51, "::")]:
            local.pid = pid
            local.laddr.ip = host
            with self.assertRaises(RuntimeError):
                app.owns_listener()
        local.pid, local.laddr.ip = 51, "127.0.0.1"
        listeners.return_value = [local, local]
        with self.assertRaises(RuntimeError):
            app.owns_listener()

    def test_process_replacement_or_profile_change(self):
        for attr, value in [("is_running", False), ("create_time", 31.0),
                            ("exe", "another.exe"), ("cmdline", FLAGS[1:])]:
            app = desktop()
            getattr(app.proc, attr).return_value = value
            with self.assertRaises(RuntimeError):
                app.owns_listener()

    def test_page_allowlist(self):
        self.assertTrue(api.address(PAGE, PORT).startswith("ws://127.0.0.1:"))
        for key, value in [("url", "app://assets/index.html"),
                           ("url", "app://-/index.html?overlay=1"),
                           ("url", "https://example.org/"), ("type", "iframe"),
                           ("id", "B" * 32), ("id", "../bad"),
                           ("webSocketDebuggerUrl", "ws://localhost:1/other")]:
            self.assertIsNone(api.address({**PAGE, key: value}, PORT))

    @patch.object(api.time, "sleep")
    @patch.object(api, "targets", return_value=[PAGE])
    @patch.object(api.socket, "create_connection")
    @patch.object(api.websocket, "create_connection")
    def test_shell_probe_before_activation(self, connection, sock, targets, sleep):
        app = desktop()
        app.owns_listener = Mock(return_value=True)
        ws = connection.return_value
        ws.recv.side_effect = [
            json.dumps({"id": i, "result": {"result": {"value": value}}})
            for i, value in [(1, False), (1, True), (2, True)]
        ]
        self.assertTrue(api.apply(app, "skin"))
        self.assertEqual(app.target, PAGE["id"])
        actual = [json.loads(c.args[0])["params"]["expression"] for c in ws.send.call_args_list]
        self.assertEqual(actual, [api.PROBE, api.PROBE, "skin"])
        self.assertEqual(ws.close.call_count, 2)

    @patch.object(Path, "exists", return_value=False)
    @patch.object(api, "assets", return_value=[1, 2])
    @patch.object(api, "bundle", return_value="new")
    @patch.object(api, "apply", return_value=True)
    def test_watcher_only_applies_one_stable_change(self, apply, bundle, assets, exists):
        app = desktop()
        app.proc.wait.side_effect = [api.psutil.TimeoutExpired(1)] * 4 + [0]
        api.watch(app, api.digest("old"))
        apply.assert_called_once_with(app, "new")
        exists.return_value = True
        app.proc.wait.side_effect = [api.psutil.TimeoutExpired(1)] * 3 + [0]
        api.watch(app, api.digest("old"))
        apply.assert_called_once()


if __name__ == "__main__":
    unittest.main()
