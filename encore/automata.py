"""Finite automata, state machines, and one universal runner.

Lessons:
  09/04 Finite automata  -> ZIP_DFA recognizes valid US zip codes.
  09/11 Turing machines  -> APP_FLOW is the state machine that drives the whole app.
  09/18 Universal machine -> run_machine() runs ANY machine you hand it as data.
                             The machines below are just encodings (dictionaries).
"""

# ---------------------------------------------------------------------------
# The universal machine: it knows nothing about zip codes or apps.
# It only knows how to read a table and follow it, one symbol at a time.
# ---------------------------------------------------------------------------

def step(machine, state, symbol):
    """Follow one transition. Returns the next state, or None (the dead state)."""
    return machine["transitions"].get(state, {}).get(symbol)


def run_machine(machine, symbols):
    """Feed a sequence of symbols through an encoded machine.

    Returns (final_state, accepted). A missing transition sends us to the dead
    state (None) and the input is rejected -- a finite automaton has no way to
    "recover" because it has no memory beyond its current state.
    """
    state = machine["start"]
    for symbol in symbols:
        state = step(machine, state, symbol)
        if state is None:
            return None, False
    return state, state in machine["accept"]


# ---------------------------------------------------------------------------
# Encoding #1: a DFA for US zip codes  ->  12345  or  12345-6789
# ---------------------------------------------------------------------------

def classify_char(char):
    """Turn a raw character into one of the DFA's alphabet symbols."""
    if char.isdigit():
        return "digit"
    if char == "-":
        return "dash"
    return "other"   # no state has an 'other' transition, so it always rejects


def _build_zip_dfa():
    transitions = {}
    # q0..q4: read the first five digits
    for i in range(5):
        transitions[f"q{i}"] = {"digit": f"q{i + 1}"}
    # q5: five digits read; optionally a dash starts the +4 extension
    transitions["q5"] = {"dash": "q6"}
    # q6..q9: read the four extension digits
    for i in range(6, 10):
        transitions[f"q{i}"] = {"digit": f"q{i + 1}"}
    return {
        "start": "q0",
        "accept": {"q5", "q10"},
        "transitions": transitions,
    }


ZIP_DFA = _build_zip_dfa()


def is_valid_zip(text):
    symbols = [classify_char(c) for c in text.strip()]
    _, accepted = run_machine(ZIP_DFA, symbols)
    return accepted


# ---------------------------------------------------------------------------
# Encoding #2: the app itself is a state machine.
#   START --login/demo--> AUTHED --set_location--> LOCATED --search--> RESULTS
# Routes in app.py ask this table whether an action is allowed right now.
# ---------------------------------------------------------------------------

APP_FLOW = {
    "start": "START",
    "accept": {"RESULTS"},
    "transitions": {
        "START":   {"login": "AUTHED", "demo": "AUTHED"},
        "AUTHED":  {"set_location": "LOCATED", "logout": "START"},
        "LOCATED": {"set_location": "LOCATED", "search": "RESULTS", "logout": "START"},
        "RESULTS": {"set_location": "LOCATED", "search": "RESULTS", "logout": "START"},
    },
}
