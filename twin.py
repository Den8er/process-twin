"""Simulate two coupled water tanks and export replayable ML incident investigations."""
import json
from pathlib import Path
from random import Random

from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix, f1_score

SCENARIOS = ("normal", "leak", "drift", "stiction")
ONSET, WINDOW, LENGTH = 45, 14, 145
FEATURES = ("balance_a", "balance_b", "valve_gap")


def simulate(scenario, seed):
    rng = Random(seed)
    a, b = rng.uniform(69, 74), rng.uniform(43, 49)
    valve = 62
    strength = rng.uniform(.82, 1.19)
    rows = []
    for t in range(LENGTH):
        fault = scenario if t >= ONSET else "normal"
        target = 52 + 5 * rng.uniform(-.2, .2)
        command = max(10, min(90, 58 + 2.7 * (b - target)))
        if fault != "stiction":
            valve += .42 * (command - valve)
        elif t == ONSET:
            valve = max(0, valve - 9 * strength)  # Jam following a closing excursion.
        pump = 2.6 + .32 * (t % 24 / 24) + rng.gauss(0, .06)
        returned = valve * .057 * (max(b, 2) / 50) ** .5
        loss = .53 * strength if fault == "leak" else 0
        a += returned - pump + loss  # Simulated make-up water maintains inventory
        b += pump - returned - loss
        drift = (t - ONSET) * .33 * strength if fault == "drift" else 0
        rows.append({
            "t": t, "a": round(a + drift + rng.gauss(0, .15), 3),
            "b": round(b + rng.gauss(0, .15), 3),
            "pump": round(pump, 3), "return": round(returned, 3),
            "makeup": round(loss + rng.gauss(0, .015), 3),
            "cmd": round(command, 3), "valve": round(valve, 3)
        })
    return rows


def features(window):
    first, last = window[0], window[-1]
    n = len(window)-1
    observed_a = (last["a"] - first["a"]) / n
    observed_b = (last["b"] - first["b"]) / n
    expected_a = sum(r["return"] - r["pump"] + r["makeup"] for r in window[1:]) / n
    expected_b = sum(r["pump"] - r["return"] for r in window[1:]) / n
    tracking = sum(abs(r["cmd"] - r["valve"]) for r in window[1:]) / n
    return [observed_a - expected_a, expected_b - observed_b, tracking]


def observations(rows):
    return [features(rows[i-WINDOW+1:i+1]) for i in range(WINDOW-1, len(rows))]


def dataset(seeds):
    samples, labels = [], []
    for seed in seeds:
        for fault in SCENARIOS:
            rows = simulate(fault, seed)
            for t, values in enumerate(observations(rows), WINDOW-1):
                if t < ONSET or t >= ONSET+WINDOW:
                    samples.append(values)
                    labels.append("normal" if t < ONSET else fault)
    return samples, labels


def replay(model, scenario, seed):
    rows = simulate(scenario, seed)
    vectors = observations(rows)
    scores = model.predict_proba(vectors)
    active = set()
    sustained = 0
    events = []
    for index, row in enumerate(rows):
        if index < WINDOW-1:
            continue
        vector = vectors[index-WINDOW+1]
        row["evidence"] = dict(zip(FEATURES, (round(x, 3) for x in vector)))
        row["scores"] = {label: round(float(score), 3)
                         for label, score in zip(model.classes_, scores[index-WINDOW+1])}
        alarms = {
            "balance_a": abs(vector[0]) > .25, "balance_b": vector[1] > .26,
            "valve_gap": vector[2] > 4.0, "level_a": row["a"] > 90,
            "level_b": row["b"] < 44
        }
        sustained = sustained + 1 if any(alarms.values()) else 0
        alarms["persistent"] = sustained >= 8
        alarms["makeup_high"] = row["makeup"] > .35
        for key, triggered in alarms.items():
            if triggered != (key in active):
                events.append({"t": index, "tag": key, "active": triggered})
                if triggered:
                    active.add(key)
                else:
                    active.remove(key)
    return {"rows": rows, "events": events}


def build():
    x, y = dataset(range(36))
    model = RandomForestClassifier(n_estimators=55, min_samples_leaf=6, random_state=7, n_jobs=1)
    model.fit(x, y)
    test_x, test_y = dataset(range(100, 112))
    predicted = model.predict(test_x)
    metric = {
        "macro_f1": round(float(f1_score(test_y, predicted, average="macro")), 3),
        "matrix": confusion_matrix(test_y, predicted, labels=SCENARIOS).tolist(),
        "test_runs": 12 * len(SCENARIOS),
        "train_runs": 36 * len(SCENARIOS),
        "window_samples": len(test_y)
    }
    cases = {scenario: replay(model, scenario, 257) for scenario in SCENARIOS}
    for scenario, case in cases.items():
        case["first_detection"] = next((r["t"] for r in case["rows"] if r["t"] >= ONSET
                                        and r.get("scores", {}).get(scenario, 0) >= .75), None) if scenario != "normal" else None
    return {"evaluation": metric, "cases": cases, "fault_at": ONSET, "window": WINDOW}


if __name__ == "__main__":
    path = Path(__file__).resolve().parent / "docs" / "replays.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(build(), separators=(",", ":")), encoding="utf-8")
    print(path)
