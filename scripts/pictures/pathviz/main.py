from dijkstra import dijkstra
from network import TRAINS

START = "Stuttgart"
dist = dijkstra(TRAINS, START)

print(f"From {START}")
for city, minutes in sorted(dist.items(), key=lambda way: way[1]):
    print(f"  {city:<11}{minutes // 60}:{minutes % 60:02}")
