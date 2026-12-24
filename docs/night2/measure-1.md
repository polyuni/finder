# Tour: frame times, all numbers

For the pull request of task 1, made with `node scripts/measure_tour.mjs`. "Before" is `main` at d776e78, "after" is this branch. Times in ms.
Chromium without a graphics card: the map's drawing commands are counted, not carried out. So the numbers say nothing about how long a real graphics card takes, nor about Safari itself.
Before and after were measured one after the other while the computer had little else to do (load 2.5 to 4.4 on 4 cores, for the iPhone up to 6.7).

## Phone, processor 4 times slower, before

Shadow map 4096, map 1.32 million pixels.

| Step | Median | 95 % | Worst | Over 50 ms | Script s | Style, layout s | Layouts | Map draws moving | Map draws at rest | Triangles |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 16.7 | 33.4 | 233.4 | 4 of 224 | 0.4 | 1.1 | 204 | 0 | 0 | 0k |
| 2 | 16.7 | 16.8 | 66.7 | 2 of 170 | 0.2 | 0.7 | 285 | 0 | 0 | 0k |
| 3 | 16.7 | 16.8 | 100 | 1 of 161 | 0.2 | 0.7 | 272 | 0 | 0 | 0k |
| 4 | 16.7 | 16.8 | 183.3 | 8 of 645 | 0.9 | 3.1 | 492 | 0 | 0 | 0k |
| 5 | 49.9 | 133.4 | 3566.5 | 46 of 197 | 3.2 | 1.6 | 268 | 174 | 39 | 1549k |
| 6 | 33.4 | 83.3 | 133.2 | 14 of 79 | 0.8 | 0.5 | 104 | 79 | 47 | 992k |
| 7 | 16.7 | 33.3 | 283.3 | 1 of 149 | 0.2 | 1 | 292 | 2 | 0 | 992k |
| all | 16.7 | 50 | 3566.5 | 76 of 1625 | 5.9 | 8.7 | 1917 | 255 | 86 |  |

## Phone, processor 4 times slower, after

Shadow map 2048, map 0.74 million pixels.

| Step | Median | 95 % | Worst | Over 50 ms | Script s | Style, layout s | Layouts | Map draws moving | Map draws at rest | Triangles |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 16.7 | 33.4 | 133.4 | 2 of 207 | 0.2 | 0.3 | 30 | 0 | 0 | 0k |
| 2 | 16.7 | 33.4 | 233.3 | 4 of 154 | 0.2 | 0.2 | 15 | 0 | 1 | 1255k |
| 3 | 16.7 | 33.4 | 783.4 | 3 of 145 | 0.1 | 0.2 | 15 | 0 | 0 | 0k |
| 4 | 16.7 | 33.3 | 133.4 | 7 of 628 | 0.4 | 1.1 | 71 | 0 | 0 | 0k |
| 5 | 16.7 | 33.4 | 200.1 | 6 of 415 | 0.6 | 0.8 | 32 | 3 | 0 | 703k |
| 6 | 16.7 | 49.9 | 166.6 | 4 of 129 | 0.2 | 0.4 | 15 | 1 | 0 | 703k |
| 7 | 16.7 | 33.3 | 116.7 | 2 of 157 | 0.1 | 0.3 | 17 | 0 | 0 | 0k |
| all | 16.7 | 33.4 | 783.4 | 28 of 1835 | 1.8 | 3.3 | 195 | 4 | 1 |  |

## Desktop, processor 2 times slower, before

Shadow map 8192, map 1.30 million pixels.

| Step | Median | 95 % | Worst | Over 50 ms | Script s | Style, layout s | Layouts | Map draws moving | Map draws at rest | Triangles |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 16.7 | 33.3 | 66.6 | 1 of 217 | 0.2 | 0.4 | 205 | 0 | 0 | 0k |
| 2 | 16.7 | 16.8 | 33.4 | 0 of 179 | 0.1 | 0.4 | 248 | 0 | 0 | 0k |
| 3 | 16.7 | 16.8 | 33.4 | 0 of 188 | 0.1 | 0.4 | 296 | 0 | 0 | 0k |
| 4 | 16.7 | 33.3 | 116.7 | 1 of 687 | 0.5 | 1.6 | 616 | 0 | 0 | 0k |
| 5 | 16.7 | 50 | 2333.3 | 15 of 366 | 3 | 1 | 395 | 347 | 83 | 2494k |
| 6 | 33.3 | 33.4 | 50.1 | 2 of 144 | 0.9 | 0.5 | 187 | 144 | 82 | 1548k |
| 7 | 16.7 | 33.4 | 116.7 | 1 of 160 | 0.1 | 0.4 | 296 | 2 | 0 | 1545k |
| all | 16.7 | 33.4 | 2333.3 | 20 of 1941 | 4.9 | 4.7 | 2243 | 493 | 165 |  |

## Desktop, processor 2 times slower, after

Shadow map 8192, map 1.30 million pixels.

| Step | Median | 95 % | Worst | Over 50 ms | Script s | Style, layout s | Layouts | Map draws moving | Map draws at rest | Triangles |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 16.7 | 16.8 | 616.6 | 1 of 235 | 0.1 | 0.1 | 30 | 0 | 0 | 0k |
| 2 | 16.7 | 16.8 | 50 | 0 of 182 | 0.1 | 0.1 | 18 | 0 | 0 | 0k |
| 3 | 16.7 | 16.8 | 33.4 | 0 of 190 | 0.1 | 0.1 | 15 | 0 | 0 | 0k |
| 4 | 16.7 | 16.8 | 83.4 | 2 of 738 | 0.2 | 0.4 | 70 | 0 | 0 | 0k |
| 5 | 16.7 | 33.3 | 183.3 | 4 of 470 | 0.5 | 0.5 | 36 | 17 | 81 | 1113k |
| 6 | 16.7 | 33.4 | 50 | 0 of 195 | 0.3 | 0.2 | 23 | 50 | 0 | 1113k |
| 7 | 16.7 | 16.8 | 66.6 | 1 of 194 | 0.1 | 0.1 | 26 | 0 | 0 | 0k |
| all | 16.7 | 16.8 | 616.6 | 8 of 2204 | 1.4 | 1.5 | 218 | 67 | 81 |  |

## iPhone (pictures), processor 4 times slower, after

| Step | Median | 95 % | Worst | Over 50 ms | Script s | Style, layout s | Layouts | Map draws moving | Map draws at rest | Triangles |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 16.7 | 33.4 | 50.1 | 1 of 193 | 0.1 | 0.2 | 10 | 0 | 0 | 0k |
| 2 | 16.7 | 16.8 | 49.9 | 0 of 176 | 0.1 | 0.2 | 11 | 0 | 0 | 0k |
| 3 | 16.7 | 33.3 | 33.4 | 0 of 154 | 0.1 | 0.2 | 11 | 0 | 0 | 0k |
| 4 | 16.7 | 33.4 | 250 | 19 of 575 | 0.4 | 0.8 | 34 | 0 | 0 | 0k |
| 5 | 16.7 | 50 | 66.7 | 6 of 361 | 0.4 | 0.4 | 18 | 0 | 0 | 0k |
| 6 | 16.8 | 66.6 | 100.1 | 12 of 106 | 0.1 | 0.2 | 12 | 0 | 0 | 0k |
| 7 | 16.7 | 50 | 83.4 | 4 of 110 | 0.1 | 0.2 | 12 | 0 | 0 | 0k |
| all | 16.7 | 50 | 250 | 42 of 1675 | 1.3 | 2.2 | 108 | 0 | 0 |  |

One long frame is left (step 1 or 3, 620 to 780 ms): the ground of the map is painted and handed to the graphics card in one piece, and somebody tapped in the middle of it. It only starts while the figure stands still. Without a graphics card the processor does that work here, so it should be much shorter on a real device; that is not measured.
