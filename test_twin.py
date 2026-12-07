import pytest
from twin import ONSET, SCENARIOS, build, simulate


@pytest.fixture(scope="module")
def report():
    return build()


@pytest.mark.parametrize("case", SCENARIOS)
def test_replays(report, case):
    replay = report["cases"][case]
    assert [r["t"] for r in replay["rows"]] == list(range(len(replay["rows"])))
    assert max(replay["rows"][-1]["scores"], key=replay["rows"][-1]["scores"].get) == case
    if case != "normal":
        assert 0 <= replay["first_detection"] - ONSET < 30
        assert replay["events"]


def test_reproducible_and_evaluated(report):
    assert simulate("normal", 3) == simulate("normal", 3)
    assert report["evaluation"]["test_runs"] == 48
    assert sum(map(sum, report["evaluation"]["matrix"])) == report["evaluation"]["window_samples"]
