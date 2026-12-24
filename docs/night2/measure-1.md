# Tour: frame times, raw numbers

For the pull request of task 1. Chromium without a real graphics card: the map's drawing commands are counted, not carried out, so these numbers say nothing about a real graphics card or Safari.
Columns: median / 95th percentile / worst frame in ms, frames over 50 ms, script s, style and layout s, layouts, map draws while something moves, map draws at rest.

"Before" is `main` at d776e78, with the holiday's data and a clock set to noon. "Half way" was measured in the middle of the work, a last run is still missing.

## Phone, processor 4 times slower

| Step | Before | Half way |
|---|---|---|
| 1 | 16.7/16.8/200, 1, 0.4, 1.1, 219, 0, 0 | 16.7/100/633, 15, 0.1, 0.3, 26, 1, 0 |
| 2 | 16.7/16.8/117, 2, 0.3, 0.9, 303, 0, 0 | 16.7/16.8/83, 2, 0.2, 0.2, 15, 0, 0 |
| 3 | 16.7/16.8/100, 1, 0.2, 0.7, 265, 0, 0 | 16.7/33.3/83, 1, 0.1, 0.2, 16, 0, 0 |
| 4 | 16.7/33.3/283, 14, 0.9, 3.4, 524, 0, 0 | 16.7/33.3/183, 7, 0.4, 1.1, 70, 0, 0 |
| 5 | 49.9/117/3017, 47, 3.4, 1.7, 262, 173, 43 | 16.7/33.4/167, 6, 0.6, 0.8, 32, 3, 0 |
| 6 | 49.9/83/117, 16, 0.8, 0.6, 98, 74, 48 | 16.7/33.4/67, 2, 0.2, 0.3, 15, 1, 0 |
| 7 | 16.7/33.3/217, 1, 0.3, 1.0, 286, 2, 0 | 16.7/33.3/133, 1, 0.1, 0.3, 17, 0, 0 |

## Desktop, processor 2 times slower

| Step | Before | Half way |
|---|---|---|
| 1 | 16.7/33.4/83, 2, 0.2, 0.5, 194, 0, 0 | 16.7/16.8/733, 4, 0.1, 0.1, 29, 1, 0 |
| 2 | 16.7/16.8/34, 0, 0.2, 0.5, 242, 0, 0 | 16.7/16.8/33, 0, 0.1, 0.1, 16, 0, 0 |
| 3 | 16.7/16.8/50, 0, 0.2, 0.5, 286, 0, 0 | 16.7/16.8/33, 0, 0.1, 0.1, 15, 0, 0 |
| 4 | 16.7/33.3/133, 3, 0.6, 2.0, 656, 0, 0 | 16.7/16.8/150, 2, 0.3, 0.5, 68, 0, 0 |
| 5 | 33.3/66.6/2450, 21, 3.0, 1.1, 333, 274, 65 | 16.7/16.8/83, 2, 0.4, 0.4, 39, 18, 71 |
| 6 | 33.3/33.4/83, 1, 0.9, 0.5, 172, 132, 78 | 16.7/33.4/67, 2, 0.3, 0.3, 24, 43, 0 |
| 7 | 16.7/33.4/133, 3, 0.2, 0.5, 291, 2, 0 | 16.7/16.8/67, 1, 0.1, 0.2, 26, 0, 0 |

- Triangles per map frame, highest: phone 1549k before, 703k half way (step 5); desktop 2494k before, 1113k half way.
- Size of the map on the phone: 1.32 before, 0.74 million pixels half way.
- Step 1 was worse half way, because the map was still being built when the tour started after 4 s. That was changed afterwards.
