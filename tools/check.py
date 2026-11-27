#!/usr/bin/env python3
"""
Sanity checks for quiet hours.

1. The letter grid in playground/index.html spells every word where it says it does.
2. Every 5-minute time (144 of them) reads in order: left to right, top to bottom,
   and no two lit words touch on the same row.
3. Every opacity rule in assets/*/opacity-rules.txt lights exactly the right
   layers for all 1,440 minutes of the day.

Run:  python3 tools/check.py
"""
import json, math, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
html = (ROOT / "playground" / "index.html").read_text()

rows = json.loads(re.search(r"const ROWS=(\[.*?\]);", html).group(1).replace("'", '"'))
words_js = re.search(r"const WORDS=\{(.*?)\};", html, re.S).group(1)
WORDS = {k: tuple(map(int, v.split(","))) for k, v in re.findall(r"(\w+):\[([\d,]+)\]", words_js)}

HOURS = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"]
PHRASES = [[], ["mfive", "past"], ["mten", "past"], ["quarter", "past"], ["twenty", "past"],
           ["twenty", "mfive", "past"], ["half", "past"], ["twenty", "mfive", "to"], ["twenty", "to"],
           ["quarter", "to"], ["mten", "to"], ["mfive", "to"]]
LAYER_KEY = {"m_half": "half", "m_quarter": "quarter", "m_twenty": "twenty", "m_ten": "mten",
             "m_five": "mfive", "past": "past", "to": "to", **{"h_" + h: h for h in HOURS}}

errors = []

# 1. grid spells the words
for key, (r, a, b) in WORDS.items():
    word = key[1:] if key in ("mfive", "mten") else key
    got = rows[r - 1][a - 1:b]
    if got != word:
        errors.append(f"grid: {key} at R{r} C{a}-{b} spells '{got}'")


def lit_words(h, m):
    """h = hour 0-23, m = minute 0-59 -> list of WORDS keys, in reading order."""
    return PHRASES[m // 5] + [HOURS[(h + (m >= 35)) % 12]]


# 2. reading order + spacing
for h in range(12):
    for m in range(0, 60, 5):
        pos = [WORDS[w] for w in lit_words(h, m)]
        for (r1, a1, b1), (r2, a2, b2) in zip(pos, pos[1:]):
            if not (r2 > r1 or (r2 == r1 and a2 > b1 + 1)):
                errors.append(f"order: {h}:{m:02d} -> {lit_words(h, m)}")

# 3. Watch Face Studio rules
def evaluate(rule, hour_1_12, minute):
    cond, on, off = re.fullmatch(r"\((.*)\)\?(\d+):(\d+)", rule).groups()
    expr = cond.replace("[MIN]", str(minute)).replace("[HOUR_1_12]", str(hour_1_12)).replace("floor", "math.floor")
    return int(on) if eval(expr, {"math": math}) else int(off)


packs = sorted(ROOT.glob("assets/*/opacity-rules.txt"))
if not packs:
    errors.append("no assets/*/opacity-rules.txt found")
for pack in packs:
    rules = dict(re.findall(r"^\d+_(\w+)\.png\n  (.+)$", pack.read_text(), re.M))
    if len(rules) != 23:
        errors.append(f"{pack}: expected 23 rules, found {len(rules)}")
    for h in range(24):
        for m in range(60):
            h12 = h % 12 or 12
            want_words = set(lit_words(h, m))
            for layer, rule in rules.items():
                if layer.startswith("dot"):
                    want = int(layer[3:]) <= m % 5
                else:
                    want = LAYER_KEY[layer] in want_words
                got = evaluate(rule, h12, m) == 100
                if got != want:
                    errors.append(f"{pack.parent.name}: {layer} wrong at {h:02d}:{m:02d}")

if errors:
    print(f"FAILED ({len(errors)} problems)")
    print("\n".join(errors[:30]))
    sys.exit(1)
print(f"OK: grid spells all {len(WORDS)} words, all 144 times read in order, "
      f"and {len(packs)} rule file(s) are correct for all 1,440 minutes.")
