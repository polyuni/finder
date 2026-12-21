// Component map for tools/port-diff.mjs.
// map: static selector (as in design/parts/*.css, without .P) ->
//      live selector, or a list of candidates (first one found in the live
//      CSS is used). phone: true = component exists only on phones, so the
//      static rules are compared with the live max-width:760px cascade.

export const COMPONENTS = [
  // ---------- shared components ----------
  { section: "shared-components", name: "Base: icons + utilities",
    live: "site/style.css (top)", map: {
      ".i": ".i", ".mu": [".mu", ".muted"], ".row": ".row", ".cg": ".cg" } },
  { section: "shared-components", name: "Button (+ Directions)",
    live: "app.js cardBtns(), route()", map: {
      ".btn": ".btn", ".btn.sm": ".btn.sm", ".btn.acc": ".btn.main",
      ".btn.dir": [".btn.dir", ".dir"], ".btn.ghost": [".btn.ghost"],
      ".btn.sq": [".btn.sq", ".sq"] } },
  { section: "shared-components", name: "Chip",
    live: "app.js fchips(), tri()", map: {
      ".chip": ".chip", ".chip.sel": ".chip[aria-pressed=true]",
      ".chip.onp": ".chip.onp", ".chip.cnt": ".cnt" } },
  { section: "shared-components", name: "Notice pill",
    live: "app.js wknote(), stale()", map: { ".notice": ".wknote" } },
  { section: "shared-components", name: "Card + photo",
    live: "app.js card()", map: {
      ".card": ".card", ".img": ".card .ph", ".img .tl": [".card .ph .wchip"] } },
  { section: "shared-components", name: "Favorite heart (round button)",
    live: "app.js heart(), saveBtn()", map: {
      ".rb": ".heart", ".rb.on .i": "[data-save][aria-pressed=true] .i" } },
  { section: "shared-components", name: "Meter bar",
    live: "app.js meter(), bar()", map: { ".bar": ".meter", ".bar i": ".meter i" } },
  { section: "shared-components", name: "Rating stars",
    live: "app.js stars(), rate2()", map: {
      ".stars": ".stars", ".stars .i": ".rt .stars .i", ".stars .o": ".stars .i.o",
      ".stars::after": ".stars::after", ".rate": ".fo .rt" } },
  { section: "shared-components", name: "Campus box + sort control + filter tile",
    live: "app.js ctlHead()", map: {
      ".box": ".ctl2 .campcard", ".sort": ".ctl2 .sortpill", ".ft": ".fbtn3",
      ".dv": ".ctl2 .sortpill .sep" } },
  { section: "shared-components", name: "Segmented pill",
    live: "app.js avgOf() trends view (.seg2), .seg3 on map", map: {
      ".seg": [".trendsv .seg2", ".seg2"], ".seg button": [".trendsv .seg2 button", ".seg2 button"],
      ".seg button[aria-pressed=true]": [".trendsv .seg2 button[aria-pressed=true]"] } },
  { section: "shared-components", name: "Underline tabs",
    live: "app.js mprev() (.vsw), trends (.tswitch)", map: {
      ".ut": ".vsw", ".ut button": ".vsw button",
      ".ut button[aria-pressed=true]": ".vsw button[aria-pressed=true]",
      ".ut.s": ".trendsv .tswitch", ".ut.s button": ".trendsv .tswitch a" } },
  { section: "shared-components", name: "Section title",
    live: "app.js roomsNow() (#main .head)", map: {
      ".st": "#hero.tall~#main .head", ".st h2": "#hero.tall~#main .head h2" } },
  { section: "shared-components", name: "Today control (date/time + location)",
    live: "index.html .tools, app.js tchip(), topChips()", map: {
      ".today": ".tools", ".today .tb": ".tools .tchip",
      ".today .tb.off": ".tools .tchip.when.set", ".today .ld": ".tools .ldot",
      ".today .mn": [".tools .tdiv"] } },
  { section: "shared-components", name: "Header row (desktop top bar)",
    live: "index.html header#nav, nav#tabs", map: {
      ".top": ["#nav", "header.nav", ".nav"], ".brand": ".brand.glass",
      ".logo": ".brand .logo", ".tabs": ".tabs", ".tabs a": ".tabs a",
      ".tabs a[aria-current]": ".tabs a[aria-current]" } },
  { section: "shared-components", name: "Phone header",
    live: "index.html header#nav (phone media)", phone: true, map: {
      ".phd": ["#nav", "header.nav", ".nav"], ".phd .logo": ".brand .logo" } },
  { section: "shared-components", name: "Notification bell + popover",
    live: "index.html #ntf, app.js wknote()/stale()", map: {
      ".bell": ".tools .bell", ".bell b": ".tools .bell b", ".ntf": ".ntf",
      ".ntf .pv": ".ntf .pv", ".pvh": ".pvh", ".nti": ".nti", ".nti .ic": ".nti .ic",
      ".nti .nd": ".nti .nd", ".nti .nb": ".nti .nb" } },
  { section: "shared-components", name: "Page header row (title + controls)",
    live: "app.js ctlHead()", map: {
      ".head": ".ctl2", ".head .ht": ".ctl2 .ctlC", ".head .hi": ".ctl2 .ctlC .sic",
      ".head h1": ".ctl2 .ctlC b", ".head .hs": ".ctl2 .ctlC>span:not([class])",
      ".head .ctl": ".ctl2 .ctlN" } },
  { section: "shared-components", name: "Popup (building / study place / dish)",
    live: "app.js openSheet(), DETAIL, pfoot()", map: {
      ".ov": ["dialog.sheet::backdrop", "dialog.sheet"], ".pop": [".pd", "dialog.sheet"],
      ".pop>.img": [".pd .dphoto", ".pd .ph"], ".pop .ph-h": ".pd .pdh",
      ".pop .x": ":is(dialog.sheet>.close,.schx,.pkx,.mpx)", ".pop .act": ".pfoot",
      ".pop .sec": [".pd .sec"] } },
  { section: "shared-components", name: "Popup pieces (tiles, panels, sparkline)",
    live: "app.js DETAIL, gk(), spark(), lchart()", map: {
      ".tiles": [".pd .tiles"], ".tile": [".pd .tcard", ".tcard"], ".big": ".pd .big3 b",
      ".gk": ".pd .gk li", ".cap": ".pd .gkh", ".pnl": [".pd .tcard", ".tcard"],
      ".spk": [".spk"] } },
  { section: "shared-components", name: "Phone nav (bottom bar)",
    live: "index.html nav#tabs (phone media)", phone: true, map: {
      ".nav": ".tabs", ".nav a": ":root[data-mode] .tabs a",
      ".nav a .i": ":root[data-mode] .tabs a .i",
      ".nav a[aria-current]": ":root[data-mode] .tabs a[aria-current]",
      ".nav a[aria-current] .i": ":root[data-mode] .tabs a[aria-current] .i" } },

  // ---------- main page ----------
  { section: "main", name: "Hero + search (ask)",
    live: "index.html #hero, .ask", map: {
      ".hero": "#hero.tall", ".hero>.img": "#hero.tall .pics",
      ".hero h1": "#hero.tall .lead h1", ".hero p": "#hero.tall .lead>p",
      ".ask": ".ask", ".ask small": ".ask small", ".ask input": ".ask input",
      ".go": ".ask .go" } },
  { section: "main", name: "Summary cards",
    live: "app.js roomsNow(), tile()", map: {
      ".sum": ".now", ".sum .card": ".now a", ".sum h3": ".now span.t", ".sum p": ".now p" } },
  { section: "main", name: "Best place right now (big card + grid)",
    live: "app.js roomsNow() (.duo), card(big)", map: {
      ".best": ".duo", ".best .big-c": ".duo .big1", ".best .big-c .img": ".duo .big1 .ph",
      ".best .big-c h4": ".duo .big1 h3" } },
  { section: "main", name: "Campus band (time slider + map)",
    live: "app.js bandHtml(), bandPaint()", map: {
      ".band": ".band", ".band h2": ".band h2", ".band p": ".band p",
      ".slider": [".band .slider", ".slider"], ".band .mapbox": ".band .pic",
      ".grd": [".band .grd"], ".lg": [".band .lg"] } },
  { section: "main", name: "Footer",
    live: "index.html footer#foot", map: {
      ".foot": ["#foot", "footer"], ".foot h2": ["#foot h2", "footer h2"],
      ".foot a": ["#foot a", "footer a"] } },

  // ---------- map ----------
  { section: "map", name: "Map canvas + buildings",
    live: "app.js paintMap(), map3d.js", map: {
      ".map": ["#mv", ".mapv"], ".bk": ["#mv .bk"], ".map .w": ["#mv .w"] } },
  { section: "map", name: "Map pins (building labels)",
    live: "app.js drawPins(), placePins()", map: {
      ".pin": "#pins .pin .b", ".pin.g": "#pins .pin.g .b", ".pin.a": "#pins .pin.a .b",
      ".pin.r": "#pins .pin.r .b", ".pin.on": "#pins .pin.on .b" } },
  { section: "map", name: "Map zoom controls",
    live: "app.js FIG markup (.mzoom)", map: {
      ".mctl": [".mzoom"], ".mctl button": [".mzoom button"] } },
  { section: "map", name: "Desktop map panel + edge handle",
    live: "app.js FIG markup (.mside, .mhide)", map: {
      ".mp": ".mside", ".hdl": ".mhide", ".seg.sq3": ".mtop .seg3",
      ".seg.sq3 button": [".mtop .seg3 button"] } },
  { section: "map", name: "Campus picker in panel",
    live: "app.js FIG markup (.camp)", map: {
      ".cps": ".camp", ".cps button": ".camp button",
      ".cps [aria-pressed=true]": ".camp button[aria-pressed=true]",
      ".cps .th": [".camp button img"] } },
  { section: "map", name: "Nearest card in panel",
    live: "app.js reMapList() (.mnear)", map: {
      ".nr": ".mnear", ".nr .hi": ".mnear .sic", ".nr b": ".mnear .st b",
      ".nr small": ".mnear .st small" } },
  { section: "map", name: "List rows in panel",
    live: "app.js reMapList(), li()", map: {
      ".lr": ".mlist .li", ".lr .th": ".mlist .li>button img", ".lr b": ".mlist .li .lt b",
      ".lr small": ".mlist .li .lt small", ".lr .bar": ".mlist .li .meter" } },
  { section: "map", name: "Expanded building card",
    live: "app.js xcard(), cardBtns()", map: {
      ".xc": [".mlist .xcard", ".xcard"], ".xc .act": [".mlist .act"],
      ".xc .act .btn": ".mlist .act .btn" } },
  { section: "map", name: "Map bottom bar (phone sheet + handle)",
    live: "app.js FIG markup, pick()", phone: true, map: {
      ".shp": ".mside", ".tab": ".mhide", ".dock": [".mside .dock", ".dock"],
      ".hp": ".mhide .mhl" } },
  { section: "map", name: "Map popup (phone)",
    live: "app.js pick() (#bsheet.mpop)", phone: true, map: {
      ".pop": "#bsheet.mpop .mpop", ".pop .ph-h": "#bsheet.mpop .mpop .xh",
      ".pop h3": "#bsheet.mpop .mpop .xh b", ".pop .x": "#bsheet.mpop .mpx" } },

  // ---------- study places ----------
  { section: "study", name: "Study grid / list",
    live: "app.js studyBase(), card()", map: { ".grid": ".grid", ".list": [".list", ".rlist"] } },
  { section: "study", name: "Study place card (free-floating, no box)",
    live: "app.js card()", map: {
      ".pc": ".card", ".pc .img": ".card .ph", ".pc .pb": [".card .pb"],
      ".pc h4": ".card h3", ".pc .m": ".card .line", ".pc .f": ".card .occ",
      ".pc .rb": ".card .heart" } },

  // ---------- classrooms ----------
  { section: "classrooms", name: "Building card with room timelines",
    live: "app.js roomsNow(), RSORT, bar(), row()", map: {
      ".rm": ".bld", ".rm .bh": [".bhd"], ".rm .bh .th": ".bhd img", ".rm h3": ".bhd h3",
      ".rm .bh small": ".bhd p", ".tlr": ".bld .row", ".trk": ".bld .day",
      ".trk i": ".day i", ".tlr .u": [".till b", ".till"] } },
  { section: "classrooms", name: "Room tiles in building popup",
    live: "app.js DETAIL (.rl2)", map: {
      ".rg": ".pd .rl2", ".rc": ".pd .rl2 li", ".rc small": ".pd .rl2 li small" } },

  // ---------- mensa ----------
  { section: "mensa", name: "Dish card",
    live: "app.js dcard(), mensa.js card()", map: {
      ".dc .db": ".dc .db", ".dc h4": ".dc h3", ".dc .r1": ".dc .r1", ".ml": ".ml",
      ".sep": ".dc .sep", ".wk": ".dc .wk", ".dc .ds": ".dc .ds", ".dc .fo": ".dc .fo",
      ".price": ".price", ".chip.tag": ".chip.tag" } },
  { section: "mensa", name: "Mensas view header",
    live: "app.js mprev(), mensa.js oneHead()", map: {
      ".mh": ".mh", ".mh .th": ".mh>img", ".mh h3": ".mh h3", ".mh small": ".mh small" } },
  { section: "mensa", name: "Dish popup (price tiles, history, when)",
    live: "app.js DETAIL (.prc), mensa.js dishHtml()", map: {
      ".prc": ".prc", ".prc>div": ".prc>div", ".prc small": ".prc small", ".prc b": ".prc b",
      ".prc .on": ".prc .on", ".when": ".tcard.when", ".hist": [".pd .hist", ".hist"],
      ".prow": [".prow"] } },

  // ---------- trends ----------
  { section: "trends", name: "Trends page title",
    live: "app.js avgOf() trends view, trends.js head()", map: {
      ".trh": ".trh", ".trh .tl1": ".trh .tl1", ".trh .tl1>.i": ".trh .tl1>.i",
      ".trh h1": ".trh h1" } },
  { section: "trends", name: "Numbered section headers",
    live: "app.js trends view (.tbh / .head)", map: {
      ".sh": ".trendsv .head", ".sh h2": ".trendsv .head h2",
      ".sh .n": ".trendsv .head h2::before" } },
  { section: "trends", name: "Stats (label + big number)",
    live: "app.js tstat()", map: { ".wt": ".tstat", ".wt small": ".tstat small", ".wt b": ".tstat b" } },
  { section: "trends", name: "Now / big number / certainty",
    live: "app.js trends view (.tbig)", map: {
      ".now .l": [".tbig .tnow"], ".huge": [".tbig .huge", ".huge"], ".cert": [".cert"],
      ".pq": [".pq"] } },
  { section: "trends", name: "Graphs (line chart)",
    live: "app.js lchart()", map: {
      ".chart": [".tbig .lchart", ".lchart"], ".chart svg": [".lchart.big", ".lchart"],
      ".chart .ax": [".lchart .ax", ".lchart text"] } },
  { section: "trends", name: "Go-now cards (best pick)",
    live: "app.js weekGrid() (.bet, .rank)", map: {
      ".go3": [".bets", ".rank"], ".gc": [".bet"], ".gc.best-p": [".bet"],
      ".bp": ".bet .bp", ".gc .bt": [".bet .bt"], ".pct": [".bet .pct"] } },
  { section: "trends", name: "Week heat map",
    live: "app.js weekGrid(), heatCell()", map: {
      ".hm": ".wkg", ".hm .d>i": ".wkg button", ".hm .td>i": ".wkg button.on",
      ".hm .fc>i": [".wkg button.fc"] } },
  { section: "trends", name: "Calmest day + hours/days bars",
    live: "trends.js calmestDay(), weekly()", map: {
      ".calm": [".trendsv .calm", ".calm"], ".hrs": [".hrs", ".trbars"],
      ".days": [".days", ".trdays"] } },
  { section: "trends", name: "Legend / scale",
    live: "trends.js details() (.trkey)", map: {
      ".lgd": [".lgd", ".trkey"], ".scale": [".scale"], ".sw": [".trkey i", ".key i"] } },
];
