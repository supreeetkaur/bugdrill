import os
import tempfile

# Set before anything imports bugdrill.db, so tests never touch a real database.
os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL", f"sqlite:///{tempfile.mkdtemp()}/test.db")
