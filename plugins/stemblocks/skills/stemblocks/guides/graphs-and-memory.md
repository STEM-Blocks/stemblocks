### Graphs and memory

```json
{
  "net": { "type": "group", "layout": "tree" },
  "A": { "type": "vertex", "in": "net", "current": "t<1" },
  "B": { "type": "vertex", "in": "net", "visited": "t>=1" },
  "branch": { "type": "edge", "from": "A", "to": "B", "directed": true, "weight": 0.6 },
  "dot": { "type": "token", "edge": "branch", "s": "t" }
}
```

- Leave out vertex positions. Tree grows down from parents to children. Layered grows right. Circle follows document order and suits state diagrams. Use a short name. A custom label replaces the name and distance or the weight.
- Weights can be probabilities. Write the probabilities, distances and visit rules in the model. An edge back to its start makes a loop. Use `bend` for crowded routes. Put a token in the same group as its edge. Progress runs from zero to one.
- An `array` holds `values`. Give `head` the top index of a stack or add `tail` for a queue. Indices start at zero. Use `none` for empty cells. With `"swap": [0, 2, "t"]`, keep the original values and run time to one. The address `row.cell0` stays put.

#### Run an algorithm

Give a group `"run": "dijkstra", "start": "A", "step": "t"`. Use named edges, with nonnegative weights. A missing weight costs one. The start defaults to the first vertex. Each step inspects an edge and its fractional part moves a token. Green marks the current tree. The number under a name is a distance. An infinity sign means no route is known yet. Leave out custom vertex labels to see distances.

- For a group named `net`, use `net_steps()`, `net_comparisons(t)` (edges examined) and `net_distance(2,t)` in variables, plots and checks. Vertices count from zero in document order. Use `net_distance(2,net_steps())` for the final distance. An unreachable distance is infinite. Use a condition before putting it in a readout.
- Other runs are `bfs` and `dfs` (depth in the traversal tree), `prim` (cost of the cheapest connection) and `kruskal` (tree edges only). Use undirected edges for the last two. Keep all weights and input values in model scope. A run can have up to 128 vertices and 512 edges.
- Give an array `"run": "insertion", "step": "t"` or use `bubble`, `selection`, `quick` or `merge`. Copper compares, blue swaps, green marks sorted cells. Merge moves a winner into place by adjacent swaps. A comparison and a swap each take a step. For an array named `row`, use `row_steps()`, `row_comparisons(t)` and `row_value(0,t)`. Hyphens in names become underscores. Use `count` for a prefix of up to 64 values. Give a length slider an integer step and omit its unit so the plot samples whole lengths.
- Use `binary` on an ascending row with a `target`. The result `row_found(t)` is the index, or minus one until found. See `dijkstra` and `sorting-work` for whole lessons.
- For a table use `{"type":"grid","rows":["A","B"],"columns":["X","Y"],"value":"i+j","range":[0,2],"current":[1,1],"depends":[[0,1],[1,0]]}`. Row i and column j start at zero. Empty names hide headings. For images set `numbers` to false.
