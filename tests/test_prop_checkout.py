import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

GUARD = Path(__file__).resolve().parents[1] / "scripts" / "check_prop_checkout.sh"


@unittest.skipUnless(shutil.which("git") and shutil.which("bash"), "requires Git and Bash")
class PropCheckoutTests(unittest.TestCase):
    def test_guard_accepts_latest_main_and_refuses_a_runner_with_an_old_checkout(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)

            def git(cwd, *args):
                return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True)

            git(root, "init", "--bare", "--initial-branch=main", "remote.git")
            git(root, "clone", str(root / "remote.git"), "writer")
            writer = root / "writer"
            def commit(message):
                git(writer, "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                    "commit", "--allow-empty", "-m", message)
                git(writer, "push", "origin", "HEAD:main")

            commit("dispatch base")
            git(root, "clone", str(root / "remote.git"), "runner")
            runner = root / "runner"
            def guard():
                return subprocess.run(["bash", str(GUARD)], cwd=runner, capture_output=True, text=True)

            self.assertEqual(guard().returncode, 0)
            commit("previous release advanced main")
            rejected = guard()
            self.assertNotEqual(rejected.returncode, 0)
            self.assertIn("before spending any prop credits", rejected.stdout)
            git(runner, "merge", "--ff-only", "FETCH_HEAD")
            self.assertEqual(guard().returncode, 0)
