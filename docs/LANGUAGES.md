# Word list for all languages

One word for one thing, everywhere on the site. How the texts work: README, "Languages".

## Stays as it is, in every language

- PolyUni, Room Finder, ETH, UZH, ZB, Legi, eLink, EduApp, myStudies
- Names of buildings, rooms, streets and campuses: HG, CAB G 11, Zentrum, Hönggerberg, Irchel, Oerlikon
- Names of libraries and study places as their owners write them, dishes, mensas, food trucks, courses, people
- Wi-Fi test page, test mode, the owner's page

## Tone

Short and friendly, to one person: German "du", French and Italian "tu", Chinese 你. No exclamation marks except after "thank you" and "done". By meaning, not word by word. A button says what it does in one to three words.

## Fixed words

| English | German | French | Italian | Chinese |
|---|---|---|---|---|
| study place | Lernplatz | place de travail | posto studio | 自习地点 |
| place (any) | Ort | lieu | luogo | 地点 |
| classroom | Raum | salle | aula | 教室 |
| lecture hall | Hörsaal | auditoire | auditorio | 阶梯教室 |
| building | Gebäude | bâtiment | edificio | 楼 |
| seat | Platz | place | posto | 座位 |
| mensa | Mensa, Mensen | mensa, mensas | mensa, mense | 食堂 |
| food truck | Foodtruck | food truck | food truck | 餐车 |
| dish | Gericht | plat | piatto | 菜品, 菜 |
| free (room) | frei | libre | libero | 空闲 |
| booked (room) | besetzt | occupé | occupato | 已预订 |
| full (place) | voll | complet; 40% occupé | pieno | 满 |
| quiet, not full (Trends) | ruhig | calme | tranquillo | 不挤 |
| quiet, not loud | ruhig | calme | silenzioso | 安静 |
| closed | geschlossen | fermé | chiuso | 关闭 |
| usually | üblich, sonst | d’habitude | di solito | 平时 |
| forecast | Prognose | prévision | previsione | 预测 |
| live | live | en direct | in tempo reale | 实时 |
| saved | gemerkt | favoris | salvati | 收藏 |
| favorites | Favoriten | favoris | preferiti | 收藏 |
| rating | Bewertung | note, avis | voto | 评分 |
| report | Meldung, melden | signalement, signaler | segnalazione, segnalare | 报告 |
| sync code | Sync-Code | code de synchronisation | codice di sincronizzazione | 同步码 |
| timetable | Stundenplan | horaire | orario | 课表 |
| day plan | Tagesplan | plan du jour | piano del giorno | 日计划 |
| lesson | Lektion | cours | lezione | 课 |
| not going, I’m going (to a lesson) | nicht dabei, ich bin dabei | je n’y vais pas, j’y vais | non ci vado, ci vado | 不去, 我会去 |
| exercise | Übung | exercices | esercitazione | 习题课 |
| home base | Mein Ort | point de départ | punto di partenza | 默认位置 |
| settings | Einstellungen | paramètres | impostazioni | 设置 |

## The device's own settings

"How to turn it off" on the tour's welcome card (`tour.motion`) and the steps of "Add the app to your phone" name buttons of the device. They are called there what people see on a device in that language, not what we would call them (checked on the help pages of Apple, Google and Microsoft in December 2026):

| | English | German | French | Italian | Chinese |
|---|---|---|---|---|---|
| iPhone, Mac | Reduce Motion | Bewegung reduzieren | Réduire les animations | Riduci movimento | 减弱动态效果 |
| iPhone, Mac: where | Accessibility, Motion | Bedienungshilfen, Bewegung | Accessibilité, Mouvements | Accessibilità, Movimento | 无障碍, 动态效果 |
| iPhone: for one app | Per-App Settings | App-spezifische Einstellungen | Réglages selon les apps | Impostazioni per app | 按 App 启用设置 |
| Windows | Accessibility, Visual effects, Animation effects | Barrierefreiheit, Visuelle Effekte, Animationseffekte | Accessibilité, Effets visuels, Effets d’animation | Accessibilità, Effetti visivi, Effetti di animazione | 辅助功能, 视觉效果, 动画效果 |

## How each language writes

- **German:** Swiss, never ß; «these quotes»; Velo, Trottinett, Mittag and Abend.
- **French:** « these quotes »; a space that doesn't break before : ; ? ! and inside the quotes (`site/i18n/fr.json` has them); midi and soir instead of dîner and souper, which mean other meals in France.
- **Italian:** «these quotes».
- **Chinese:** simplified; “these quotes”; full-width punctuation; a space between Chinese and Latin letters or numbers.
- **All:** times as 14:00, percent as 80%, prices as CHF 7.00.

`scripts/test_languages.mjs` checks the tone, the quotes and ß.
