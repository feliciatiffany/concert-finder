"""A word-level Markov chain that writes 'tour taglines' from your top track titles.

Lesson 11/20 (Parrish, "Language Models Can Only Write Poetry"):
the output is statistically plausible -- every word pair really appeared in
your songs -- but nobody meant it. Meaning is something *you* bring.
"""

import random

START, END = "__START__", "__END__"


def build_chain(lines):
    """Map each word to the list of words that followed it (duplicates = weight)."""
    chain = {}
    for line in lines:
        words = [START] + line.split() + [END]
        for current, following in zip(words, words[1:]):
            chain.setdefault(current, []).append(following)
    return chain


def generate(chain, rng=None, max_words=10):
    rng = rng or random.Random()
    if START not in chain:
        return ""
    word = rng.choice(chain[START])
    output = []
    while word != END and len(output) < max_words:
        output.append(word)
        word = rng.choice(chain.get(word, [END]))
    return " ".join(output)


def tagline(track_titles, rng=None):
    chain = build_chain(track_titles)
    return generate(chain, rng) or "Your encore awaits."
