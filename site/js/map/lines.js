// The lines that run on the 3D map: which places they pass, in metres from the middle of the map (x east, y north).
// The way between two places is searched on the model's own tracks and streets (network.js), so a line only needs a
// few places. Every line runs both ways, from one edge of the map to the other: nothing starts or ends in the middle.
//   every   metres of line per vehicle
export const LINES = {
  zentrum: {
    tram: {
      every: 2000,
      lines: [
        [[-166, 1880], [136, 215], [-34, -516], [-390, -702], [-1199, -1033]], // 9: Irchel, ETH, Bellevue, Bürkliplatz
        [[1199, 663], [136, 215], [-344, 428], [-690, -420], [-1199, -880]], // 6: Zoo, ETH, Bahnhofstrasse, Enge
        [[-166, 1880], [-3, 466], [-266, 640], [-344, 428], [-880, 317], [-1200, 41]], // 10: Irchel, Haldenegg, Central, HB
        [[1201, -1369], [-250, -500], [-263, 400], [-338, 1133], [-613, 1880]], // 15: Stadelhofen, Limmatquai, Central
        [[-1199, 1242], [-768, 707], [-455, 612], [-545, 1181], [-675, 1880]], // 13: Limmatplatz, HB, Schaffhauserplatz
      ],
    },
  },
  irchel: {
    tram: { every: 800, lines: [[[-560, 22], [-127, 659]], [[-342, -660], [-560, -177]]] },
    bus: {
      every: 1000,
      lines: [
        [[554, 602], [32, 278], [-560, 93]],
        [[48, -663], [148, -380], [243, 45], [554, 602]],
        [[500, 650], [375, 554], [6, 520], [-136, 655]],
        [[-136, 655], [-313, 399], [-560, 93]],
      ],
    },
  },
  oerlikon: {
    tram: {
      every: 1000,
      lines: [
        [[-345, -539], [284, -273], [561, 88], [755, 498]],
        [[196, 540], [222, 34], [224, -290], [276, -539]],
        [[771, 22], [561, 88], [755, 498]],
      ],
    },
    // one entry per track: trains keep to theirs
    train: { every: 1500, oneway: true, lines: [[[-432, -536], [562, 544]], [[552, 540], [-430, -542]], [[-414, -538], [504, 543]]] },
  },
  hoenggerberg: {
    bus: {
      every: 1000,
      lines: [
        [[597, 477], [-187, 326], [-380, 12], [-110, -586]],
        [[-471, -584], [-200, -214], [-212, -76], [-330, 47], [-187, 326], [-188, 580]],
      ],
    },
  },
};
