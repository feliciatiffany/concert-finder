"""Plot your matches: how much you like them vs how far you'd travel.

Lesson 11/13 plot notebook (matplotlib), rendered to a PNG for the web page.
"""

import base64
import io

import matplotlib

matplotlib.use("Agg")   # draw to memory, no window
import matplotlib.pyplot as plt  # noqa: E402


def affinity_vs_distance(ranked_events):
    if not ranked_events:
        return None
    fig, ax = plt.subplots(figsize=(7, 4), dpi=120)
    xs = [e["distance_miles"] for e in ranked_events]
    ys = [e["score"]["affinity"] for e in ranked_events]
    ax.scatter(xs, ys, s=60, color="#d7263d", edgecolor="#111", linewidth=0.6, zorder=3)
    labelled = set()
    for event in ranked_events:
        if event["artist"] in labelled:
            continue
        labelled.add(event["artist"])
        ax.annotate(event["artist"], (event["distance_miles"], event["score"]["affinity"]),
                    xytext=(6, 4), textcoords="offset points", fontsize=8, color="#111")
    ax.set_xlabel("Distance (miles)")
    ax.set_ylabel("Affinity (how high in your top artists)")
    ax.set_ylim(0, 1.08)
    ax.grid(True, color="#ddd", linewidth=0.6, zorder=0)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    fig.tight_layout()
    buffer = io.BytesIO()
    fig.savefig(buffer, format="png", facecolor="#faf7f0")
    plt.close(fig)
    return base64.b64encode(buffer.getvalue()).decode()
