"""Offline shortcut tests. No OS window, process, listener or desktop is used."""

from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

script = Path(__file__).resolve().parents[1] / "windows" / "launch.pyw"
spec = spec_from_loader("shortcut", SourceFileLoader("shortcut", str(script)))
gui = module_from_spec(spec)
spec.loader.exec_module(gui)


class ShortcutTests(unittest.TestCase):
    def setUp(self):
        self.api, self.kernel, self.user = Mock(), Mock(), Mock()
        self.exe = Path("Store/app/ChatGPT.exe")
        self.api.installation.return_value = self.exe, "profile"
        self.api.psutil.process_iter.return_value = []
        self.api.psutil.NoSuchProcess = ProcessLookupError
        self.kernel.CreateMutexW.return_value = 42
        self.status = Mock(return_value=0)
        dlls = {"kernel32": self.kernel, "user32": self.user}
        for override in [
            patch.object(gui, "load", return_value=self.api),
            patch.object(gui.ct, "WinDLL", create=True, side_effect=lambda name, **kw: dlls[name]),
            patch.object(gui.ct, "WINFUNCTYPE", create=True, side_effect=lambda *args: lambda fn: fn),
            patch.object(gui.ct, "set_last_error", create=True),
            patch.object(gui.ct, "get_last_error", self.status, create=True),
            patch.object(gui.time, "sleep"),
        ]:
            override.start()
            self.addCleanup(override.stop)

    def test_silent_validation(self):
        self.assertEqual(gui.main(["--self-test"]), 0)
        self.api.installation.assert_not_called()
        self.assertEqual(gui.main(["--check"]), 0)
        self.api.installation.assert_called_once()
        self.assertEqual(gui.main(["--run"]), 2)
        self.api.bundle.side_effect = ValueError("broken asset")
        self.assertEqual(gui.main(["--self-test"]), 1)
        gui.load.side_effect = SystemExit("missing dependency")
        self.assertEqual(gui.main(["--check"]), 1)
        self.user.MessageBoxW.assert_not_called()
        self.api.psutil.process_iter.assert_not_called()
        self.api.launch.assert_not_called()
        self.kernel.CreateMutexW.assert_not_called()

    def test_cold_start_releases_guard_before_watch(self):
        self.api.watch.side_effect = lambda *_: self.kernel.CloseHandle.assert_called_once()
        with patch.object(gui.sys, "stdout", None):
            self.assertEqual(gui.main([]), 0)
        self.api.launch.assert_called_once_with(self.exe, "profile")
        self.api.apply.assert_called_once_with(self.api.launch.return_value, self.api.bundle.return_value)
        self.api.digest.assert_called_once_with(self.api.bundle.return_value)
        self.api.watch.assert_called_once_with(self.api.launch.return_value, self.api.digest.return_value)
        self.user.MessageBoxW.assert_not_called()

    def test_simultaneous_click(self):
        self.status.return_value = 183
        self.assertEqual(gui.main([]), 0)
        self.api.launch.assert_not_called()
        self.api.apply.assert_not_called()
        self.kernel.CloseHandle.assert_called_once()

    def test_missing_dependency(self):
        gui.load.side_effect = SystemExit("missing dependency")
        self.assertEqual(gui.main(["--self-test"]), 1)
        self.user.MessageBoxW.assert_not_called()
        self.assertEqual(gui.main([]), 1)
        self.assertIn("安装", self.user.MessageBoxW.call_args.args[1])
        self.api.launch.assert_not_called()

    def test_apply_failure_shows_message_and_exits(self):
        self.api.apply.return_value = False
        self.assertEqual(gui.main([]), 1)
        self.api.watch.assert_not_called()
        self.assertIn("完全退出", self.user.MessageBoxW.call_args.args[1])
        self.kernel.CloseHandle.assert_called_once()

    def existing(self):
        app = Mock(pid=7, info={"name": self.exe.name})
        app.exe.return_value, app.cmdline.return_value = str(self.exe), ["app"]
        child = Mock(pid=8, info=app.info)
        child.exe.return_value, child.cmdline.return_value = str(self.exe), ["app", "--type=renderer"]
        self.api.psutil.process_iter.return_value = [app, child]
        self.user.EnumWindows.side_effect = lambda visit, _: [visit(i, 0) for i in (1, 2, 3)]
        self.user.GetWindowThreadProcessId.side_effect = lambda h, p: setattr(p._obj, "value", 8 if h.value == 1 else 7)
        self.user.GetWindow.return_value = 0
        self.user.GetWindowLongW.side_effect = lambda h, _: 0x80 if h.value == 2 else 0
        self.user.GetClassNameW.side_effect = lambda h, buf, n: setattr(buf, "value", "Chrome_WidgetWin_1")

        def bounds(hwnd, out):
            out._obj.right, out._obj.bottom = 900, 600
            return True
        self.user.GetWindowRect.side_effect = bounds
        self.user.IsIconic.return_value = False
        self.user.IsWindowVisible.return_value = True
        return app

    def test_restore_normal_minimized_or_hidden(self):
        self.existing()
        for state, flag in (("normal", None), ("minimized", 9), ("hidden", 5)):
            self.user.ShowWindowAsync.reset_mock()
            self.user.IsIconic.side_effect = [state == "minimized"] * 2 + [False]
            self.user.IsWindowVisible.side_effect = [state != "hidden"] * 2 + [True]
            self.assertEqual(gui.main([]), 0)
            self.assertEqual(self.user.SetForegroundWindow.call_args.args[0].value, 3)
            if flag:
                self.assertEqual(self.user.ShowWindowAsync.call_args.args[1], flag)
            else:
                self.user.ShowWindowAsync.assert_not_called()
        self.api.launch.assert_not_called()
        self.api.apply.assert_not_called()
        self.api.watch.assert_not_called()
        self.user.MessageBoxW.assert_not_called()

    def test_renderer_only_or_missing_arguments(self):
        proc = self.existing()
        for args in [[], ["app", "--type=gpu-process"]]:
            proc.cmdline.return_value = args
            self.assertEqual(gui.main([]), 1)
        self.user.EnumWindows.assert_not_called()
        self.api.launch.assert_not_called()
        self.api.apply.assert_not_called()

    def test_vanished_window_never_triggers_another_start(self):
        self.existing().is_running.return_value = False
        self.assertEqual(gui.main([]), 1)
        self.user.SetForegroundWindow.assert_not_called()
        self.api.launch.assert_not_called()
        self.api.apply.assert_not_called()


if __name__ == "__main__":
    unittest.main()
