"""Travel times between stations, in minutes."""

LINKS = [
    ("Stuttgart", "Karlsruhe", 38),
    ("Stuttgart", "Ulm", 45),
    ("Stuttgart", "Mannheim", 40),
    ("Karlsruhe", "Mannheim", 24),
    ("Karlsruhe", "Freiburg", 62),
    ("Mannheim", "Frankfurt", 36),
    ("Ulm", "Augsburg", 42),
    ("Augsburg", "Munich", 31),
]

TRAINS = {}
for a, b, minutes in LINKS:
    TRAINS.setdefault(a, {})[b] = minutes
    TRAINS.setdefault(b, {})[a] = minutes
