"""Give a copy of the app's browser preview the demo world of the website.

    python3 demo-world.py <copy of AETHER-OS>

A student of computer science on a Tuesday: a lecture, a thesis and a small
open-source project. Only the copy is changed, never the app itself.
"""
import json, pathlib, re, subprocess, sys
HERE = pathlib.Path(__file__).parent
R = sys.argv[1].rstrip("/") + "/src/lib/mock/"
def rd(p): return open(R+p).read()
def wr(p,s): open(R+p,"w").write(s)
v=rd("fixtures/vault.ts").replace("/Documents/Second-Brain","/Documents/Notes"); head=v[:v.index("  return [\n")]
N=[]
def note(rel,age,text): N.append((rel,age,text))
note("Algorithms/Shortest paths.md",0,r"""# Shortest paths

Exercise 4 · [[Exam plan]] · #algorithms

Dijkstra finds the shortest way from one node to every other, as long as no edge has a negative weight. With a heap it takes

$$O\big((V + E)\,\log V\big)$$

The idea: always settle the node that is closest *right now*. Its distance $d(v)$ can never get smaller again, because every other way starts with a longer step.

```python
while heap:
    d, node = heapq.heappop(heap)
    if d > dist[node]:
        continue  # an older, longer way
```

- [x] Read chapter 24.3
- [ ] Why does it fail with negative weights?
- [ ] Hand in exercise 4

See also [[Heaps]] and the project [[pathviz]].
""")
note("Algorithms/Heaps.md",0,r"""# Heaps

Lecture 7 · [[Shortest paths]] · #algorithms

A heap is a tree that keeps the smallest item on top. No parent is larger than its children:

$$a[i] \le \min\big(a[2i+1],\ a[2i+2]\big)$$

| Operation | Time |
| --- | --- |
| Look at the smallest item | constant |
| Insert an item | logarithmic |
| Take out the smallest item | logarithmic |

Python brings one along:

```python
heapq.heappush(heap, (45, "Ulm"))
minutes, city = heapq.heappop(heap)
```

- [x] Draw the tree for 5, 3, 8, 1
- [ ] Why is building a heap only linear?
""")
note("Algorithms/Exam plan.md",2,"# Exam plan\n\nWritten exam, 90 minutes, one sheet of notes allowed.\n\n- [[Shortest paths]]\n- [[Heaps]]\n- Dynamic programming\n\n- [ ] Write the sheet of notes\n")
note("Operating systems/Scheduling.md",5,"# Scheduling\n\nRound robin gives every process the same slice of time. Compare [[Page tables]].\n\n#os\n")
note("Operating systems/Page tables.md",8,"# Page tables\n\nA virtual address is split into page number and offset.\n\n#os\n")
note("Thesis/Chapter 2.md",0,"""# Chapter 2: Related work

Personal search has to work without a server. Most systems send notes to a data center first, which rules them out for lecture notes and private projects.

## Local search

- Keyword indexes answer in milliseconds and need no model.
- Embeddings find notes that use other words for the same thing, at the price of a slower first run.
- A combination of both ranks best in our small study.

## Open questions

- How large may a vault grow before the first run takes too long?
- Which notes should never be indexed?

- [x] Summarize the three papers from Tuesday
- [ ] Add the table with run times

#thesis
""")
note("Thesis/Outline.md",6,"# Outline\n\n1. Introduction\n2. [[Chapter 2]]\n3. Method\n4. Evaluation\n5. Conclusion\n\n#thesis\n")
note("Thesis/Reading list.md",4,"# Reading list\n\n- [ ] Local-first software (Kleppmann et al.)\n- [x] BM25 and beyond\n\n#thesis\n")
note("Projects/pathviz.md",1,"# pathviz\n\nDraws shortest paths on a map. Started for the exercise in [[Shortest paths]].\n\n#project\n")
note("daily/{T0}.md",0,"# {T0}\n\n- Exercise 4 with Mara after the lecture\n- Ask about the exam date\n")
note("daily/{T-1}.md",1,"# {T-1}\n\n- Finished the heap, tests are green\n")
arr=",\n".join("    { rel: "+json.dumps(r).replace("{T","§T")+", ageDays: "+str(a)+", content: "+json.dumps(t,ensure_ascii=False)+" }" for r,a,t in N)
wr("fixtures/vault.ts", head+"  const fill = (s: string) => s.replace(/[{§]T(-?\\d+)\\}/g, (_, n: string) => d(Number(n)));\n  return [\n"+arr+"\n  ].map((n) => ({ ...n, rel: fill(n.rel), content: fill(n.content) }));\n}\n")
P=HERE/"pathviz"; f={n:(P/n).read_text() for n in("dijkstra.py","network.py","main.py")}
readme="# pathviz\n\nShortest paths on a real train map, small enough to read in one evening.\n\n```\npython main.py\n```\n\n## How it works\n\n- `network.py` holds the stations and travel times.\n- `dijkstra.py` finds the shortest way to each of them.\n- `main.py` prints the result.\n\n## Contributing\n\nIssues marked “good first issue” are a friendly place to start.\n"
old=f["dijkstra.py"].replace("        if d > dist[node]:\n            continue  # an older, longer way\n","")
files={"README.md":readme,"dijkstra.py":old,"main.py":f["main.py"],"network.py":f["network.py"],"requirements.txt":"","tests/test_dijkstra.py":"from dijkstra import dijkstra\n\n\ndef test_takes_the_shorter_way():\n    graph = {\"a\": {\"b\": 4, \"c\": 1}, \"b\": {}, \"c\": {\"b\": 2}}\n    assert dijkstra(graph, \"a\") == {\"a\": 0, \"b\": 3, \"c\": 1}\n"}
w=rd("fixtures/workspace.ts")
repo={"name":"pathviz","language":"python","branch":"main","otherBranches":["map-view"],"ahead":2,"behind":0,"head":files,"staged":{},"working":{"dijkstra.py":f["dijkstra.py"]},"commits":[{"summary":"Skip ways that are already too long","author":"You","ageDays":0.1},{"summary":"Read travel times from one place","author":"You","ageDays":0.9},{"summary":"Test a graph with two ways","author":"Mara Klein","ageDays":2},{"summary":"Print the result as a table","author":"You","ageDays":3},{"summary":"First commit","author":"You","ageDays":6}]}
i=w.index("  {\n    name: \"aether-demo-app\""); j=w.index("  {\n    name: \"ferris-notes\"")
w=w[:i]+"  "+json.dumps(repo,ensure_ascii=False)+",\n"+w[j:]
wr("fixtures/workspace.ts",w)
t=rd("tasks.ts"); i=t.index("  const aether = project("); j=t.index("  const orderByColumn")
t=t[:i]+'''  const algo = project("Algorithms", "Lecture and exam", "#3b82f6", "graduation-cap", 21);
  const thesis = project("Thesis", "Search in personal notes", "#8b5cf6", "book", 60);
  const viz = project("pathviz", "Shortest paths on a map", "#0f9d8a", "code", 6);

'''+t[j:]
i=t.index("    projects: [aether"); j=t.index("    ],\n  };\n}",i)
t=t[:i]+'''    projects: [algo, thesis, viz],
    tasks: [
      task(algo, "Hand in exercise 4", "in_progress", "high", 0, []),
      task(viz, "Review Mara's pull request", "todo", "medium", 0, []),
      task(thesis, "Send chapter 2 to my supervisor", "todo", "high", 1, []),
      task(viz, "Write the README", "todo", "medium", 2, []),
      task(algo, "Book a room for the study group", "todo", "low", 3, []),
      task(thesis, "Plan the evaluation", "backlog", "medium", 9, []),
      task(algo, "Exercise 3", "done", "medium", -6, []),
'''+t[j:]
wr("tasks.ts",t)
c=rd("calendar.ts"); i=c.index("  return [\n",c.index("function seedEvents")); j=c.index("  ].map(makeEvent);",i)
c=c[:i]+'''  const D = (o: number) => Math.min(today + o, 31);
  return [
    { ...base, title: "Algorithms, lecture 7", all_day: false, start: at(D(0), 10, 15), end: at(D(0), 11, 45), color: "#3b82f6", location: "Hall 2" },
    { ...base, title: "Lunch with Mara", all_day: false, start: at(D(0), 12, 30), end: at(D(0), 13, 15), color: "#f59e0b", location: "Canteen" },
    { ...base, title: "Study group", all_day: false, start: at(D(0), 17), end: at(D(0), 18, 30), color: "#10b981", location: "Library, room 4" },
    { ...base, title: "Meeting with my supervisor", all_day: false, start: at(D(1), 14), end: at(D(1), 14, 45), color: "#8b5cf6", location: "Room 3.14" },
    { ...base, title: "Operating systems", all_day: false, start: at(D(2), 8, 15), end: at(D(2), 9, 45), color: "#3b82f6", location: "Hall 1" },
    { ...base, title: "Climbing", all_day: false, start: at(D(3), 18), end: at(D(3), 20), color: "#f43f5e" },
'''+c[j:]
wr("calendar.ts",c)
s=rd("study.ts"); i=s.index("const SEEDS: Seed[] = ["); j=s.index("\n];",i)
s=s[:i]+'''const SEEDS: Seed[] = [
  ["Algorithms", "Algorithms/Shortest paths.md", "Why does Dijkstra fail with negative weights?", "It settles the closest node for good. A negative edge could still make that way shorter later.", 0],
  ["Algorithms", "Algorithms/Shortest paths.md", "How long does Dijkstra take with a heap?", "$O((V + E)\\\\log V)$", 0],
  ["Algorithms", "Algorithms/Heaps.md", "What is on top of a min-heap?", "The smallest item.", 0],
  ["Algorithms", "Algorithms/Heaps.md", "What does a push cost?", "$O(\\\\log n)$", 0],
  ["Algorithms", "Algorithms/Heaps.md", "What does looking at the top cost?", "$O(1)$", 2],
  ["Algorithms", "Algorithms/Shortest paths.md", "What does relaxing an edge mean?", "Checking whether the way through it is shorter.", null],
  ["Operating systems", "Operating systems/Scheduling.md", "What is round robin?", "Every process gets the same slice of time in turn.", 0],
  ["Operating systems", "Operating systems/Page tables.md", "What are the parts of a virtual address?", "Page number and offset.", 0],
  ["Operating systems", "Operating systems/Page tables.md", "What does the TLB cache?", "Recent page table entries.", 1],
  ["Operating systems", "Operating systems/Scheduling.md", "What is starvation?", "A process that never gets its turn.", null],'''+s[j:]
wr("study.ts",s)
h=rd("history.ts").replace("01-Projects/Masterarbeit.md","Thesis/Chapter 2.md").replace('"01-Projects/AETHER-OS.md": 5','"Algorithms/Shortest paths.md": 4').replace('"00-Inbox/Quick Capture.md": 4','"Projects/pathviz.md": 2').replace("00-Inbox/Scratchpad.md","Projects/Scratchpad.md")
wr("history.ts",h)
r=rd("remote.ts").replace('"aether-demo-app"','"pathviz"').replace("demo/aether-demo-app","demo/pathviz")
r=re.sub(r"issues: \[item\(31.*?\n",'issues: [item(12, "Show the way on the map", "jonas", 1), item(9, "Accept a file with stations", "lena", 4), item(7, "Explain the heap in the README", "mara", 12)],\n',r)
r=re.sub(r"pulls: \[item\(33.*?\n",'pulls: [item(14, "Draw the network as SVG", "mara", 0.2, { review: "REVIEW_REQUIRED" }), item(11, "Bus lines", "you", 3, { draft: true })],\n',r)
wr("remote.ts",r)
t=rd("terminal.ts")
# What main.py really prints, for every station it can start from.
cities=sorted({c for c in re.findall(r'"([A-Z][a-z]+)"',f["network.py"])})
def travel(city):
    code=f["main.py"].replace('START = "Stuttgart"',f'START = "{city}"')
    return subprocess.run([sys.executable,"-c",code],cwd=P,capture_output=True,text=True,check=True).stdout.splitlines()
printed=json.dumps({c:travel(c) for c in cities})
t=t.replace('    case "python3":\n','    case "python3":\n      if (rest[0] === "main.py") {\n        const start = /START = "(\\w+)"/.exec(readFile(resolve(session, "main.py")) ?? "")?.[1] ?? "";\n        return nl(('+printed+' as Record<string, string[]>)[start] ?? ["KeyError"]);\n      }\n    // eslint-disable-next-line no-fallthrough\n',1)
t=t.replace("demo@aether","you@laptop")
t=t.replace("`\\x1b[90mAETHER mock shell — type \\x1b[1mhelp\\x1b[22m for commands.\\x1b[0m\\r\\n${prompt(session)}`","prompt(session)")
assert "AETHER mock shell — type" not in t
wr("terminal.ts",t)
# The assistant answers one question about the project, and asks before it runs something.
# What the assistant answers in the film. The tools and their results are the app's own.
a=rd("agent.ts"); m="const SCRIPTS: { when: RegExp; play: (scene: Scene) => Step | null }[] = [\n"
assert a.count(m)==1
a=a.replace(m,m+r"""  {
    when: /flashcards/i,
    play: (scene) => {
      const note = meantNote(scene);
      if (!note) return null;
      if (scene.step > 0) return { say: "They are in the note. The first ones come up in **Study** today." };
      const cards = [
        { front: "What is on top of a min-heap?", back: "The smallest item." },
        { front: "How long does inserting an item take?", back: "Logarithmic time: it moves up one path at most." },
        { front: "Where are the children of item i in the list?", back: "At 2i + 1 and 2i + 2." },
      ];
      return { say: "", calls: [{ action: "make_flashcards", path: note.path, cards }] };
    },
  },
  {
    when: /tests/i,
    play: ({ step }) =>
      step > 0
        ? { say: "Yes, they pass. You can push." }
        : { say: "I run them in **pathviz**.", calls: [{ action: "run_command", command: "python -m pytest -q", cwd: `${MOCK_PROJECTS_ROOT}/pathviz` }] },
  },
""")
if "MOCK_PROJECTS_ROOT" not in a.split("const SCRIPTS")[0]:
    a=a.replace('import { mockVault } from "./vaultStore";\n','import { mockVault } from "./vaultStore";\nimport { MOCK_PROJECTS_ROOT } from "./fixtures/workspace";\n',1)
wr("agent.ts",a)
n=rd("intel.ts"); n=n.replace('    case "pwd":\n','    case "python":\n      return { stdout: ".                                                    [100%]\\n1 passed in 0.02s\\n", stderr: "", exit: 0 };\n    case "pwd":\n',1)
wr("intel.ts",n)
