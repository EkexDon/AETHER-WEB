import heapq


def dijkstra(graph, start):
    """Shortest distance from start to every node."""
    dist = {start: 0}
    heap = [(0, start)]
    while heap:
        d, node = heapq.heappop(heap)
        if d > dist[node]:
            continue  # an older, longer way
        for nxt, weight in graph[node].items():
            if d + weight < dist.get(nxt, float("inf")):
                dist[nxt] = d + weight
                heapq.heappush(heap, (dist[nxt], nxt))
    return dist
