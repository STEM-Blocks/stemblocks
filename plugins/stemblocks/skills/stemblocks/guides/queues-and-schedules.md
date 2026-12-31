### Queues and schedules

For service desks, machines, processors and routers. The run goes from event to event by itself: no `states` and no `events`.

```json
{
  "time": { "duration": 480, "rate": 20, "unit": "min" },
  "nodes": {
    "desk": { "type": "queue", "arrive": 0.9, "work": 1, "servers": 1, "label": "{desk_waiting(t):1} waiting" },
    "cpu": { "type": "queue", "arrive": [0, 1, 2], "work": [8, 4, 9], "slice": 3, "look": "boxes", "names": ["A", "B", "C"] },
    "plan": { "type": "schedule", "of": "cpu", "at": { "below": "cpu" } }
  },
  "plots": { "line": { "title": "Waiting", "y": ["desk_waiting(t)"] } }
}
```

- `arrive` and `work` are both rates, in one per unit of `t`, or both lists: when each one comes, and how long each one needs. The use is `arrive/(servers*work)`.
- Read a queue named `desk` with `desk_waiting(t)`, `desk_busy(t)`, `desk_inside(t)`, `desk_served(t)` and `desk_lost(t)`. Means over time are `desk_mean_waiting(t)`, `desk_mean_inside(t)` and `desk_use(t)`. Means over those who have left are `desk_mean_wait(t)` and `desk_mean_stay(t)`. One customer, from 0: `desk_wait(3)`, `desk_arrive(3)`, `desk_start(3)`, `desk_leave(3)`. Write counts with `:1`, as in `{desk_waiting(t):1}`.
- The same `seed` gives the same customers, also at another rate, so two settings are compared fairly. One run is one day and not the mean: a law such as `rho/(work*(1 - rho))` is a curve beside it, and a check of it needs a long run and a wide `tol`. Little's law `inside = arrivals * stay` holds for every run that ends empty.
- `spread` 0 is clockwork, 1 is fully random. `"lines": "each"` gives every server its own line. `room` turns people away, `order` picks who is next, `slice` shares a server in turns, and `mark` follows one customer.
- `rows` and `columns` set how many people the line shows. The rest is written as +7. At most 4000 come in a run.
- A `schedule` also takes its own `tasks`: `[{ "name": "Dig", "start": 0, "end": 5 }]`. It fills with time. `"future": true` shows the rest, paler.
