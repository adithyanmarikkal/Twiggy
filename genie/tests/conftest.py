import pytest


@pytest.fixture(autouse=True)
def isolated_genie_db(tmp_path, monkeypatch):
    db_file = tmp_path / "genie_test.db"
    monkeypatch.setenv("GENIE_DB_PATH", str(db_file))
    yield db_file
