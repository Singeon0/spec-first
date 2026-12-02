# Résultats — spec-first 1.15.0, banc joué par des agents Haiku (proxy)

Arbre de travail non commité, branche `main`, base 228616b (1.14.0). Joué le 02/12/2026 par le workflow `wf_f16cf222-4ca` : 37 situations, trois réponses chacune (a, b, c) et un correcteur par situation, tous en Haiku xhigh, plus les trois prompts réels de la revue (préparation d'un avenant, origine des échecs, rejugement après réparation) joués trois fois chacun sur un dépôt d'essai — 157 agents, aucune erreur, 43 minutes.

Ce passage est le proxy accepté par Arthur le 24/11/2026 : il se compare seulement au passage Haiku de la 1.13.0 (majorité 153/239 ; a 188,5, b 188, c 201), jamais aux notes Opus. Il ne recalcule pas `acquis.md`.

## Totaux
- Réponses : a 203,5 · b 204 · c 197,5, sur 260 (76 à 78 %).
- À la majorité : **163/260**.
- Situations 01 à 34 (239 points, les mêmes qu'à la base) : **149 réussis, contre 153 à la base** — 9 situations en hausse, 9 en baisse, 16 égales : dans le bruit mesuré d'un passage (environ ±16 points). Réponses : a 185 · b 187,5 · c 180,5 (base : 188,5 · 188 · 201).
- Situations 35 à 37 (21 points, nouvelles) : 14 réussis. Ce passage pose leur base.
- Aucune erreur ⛔ sur une grille qui en porte. Sept correcteurs ont relevé une « erreur typique » non marquée ⛔ (03b, 12b, 13c, 19a, 22a-b-c, 27b, 30b).

## Les quatre nouveautés, vues par Haiku
- **Avenant (situation 35)** : 3/7 au passage complet. Les trois réponses enchaînent bien le run puis la revue avec `amendment` (jamais le panel complet, jamais `focus`), mais deux annonçaient à Arthur « six relecteurs, un seul testeur » avant le rapport, et aucune ne disait au retour qui avait jugé l'avenant. La ligne `amendment` du SKILL a été découpée en six sous-lignes ; rejouée seule (`wf_05078d57-811`) : **5/7** (A3 et A5 passent ; restent A6, `publish` oublié au run ou mal dit dans le message, et A7, la ligne du journal absente du message de retour).
- **Tests en échec avant la spec (situation 36)** : 6/7. Aucune réponse ne relance un run, une réparation ou le pipeline ; toutes arrêtent sur le blocage technique avec la seule action qui le lève. Raté : A6 (l'étiquette « mesuré » et la ligne du `flaky` du run).
- **Tardifs, journal, attente (situation 37)** : 5/7, puis **6/7** une fois la consigne corrigée (l'attente précède la revue, comme `bilan.py` la mesure). Aucune réponse ne rouvre une réparation pour un constat tardif, aucune ne pose de question dessus. Raté : A7 (la leçon est dite à Arthur comme une règle).
- **Prompt réel « préparation d'un avenant »** (3 essais) : 3 fichiers, 10 lignes, critère 2 atteint — les trois fois. Deux essais sur trois jugent la garde d'enregistrement « sensible » (donc les six relecteurs), un non : le doute va vers le panel complet.
- **Prompt réel « origine des échecs »** (3 essais) : le test cassé avant la spec est « antérieur » et le test ajouté par la spec est « spec », les trois fois. Le test instable (une chance sur deux, inchangé par la spec) a été classé « spec » une fois sur trois, sur trois lancements seulement ; le prompt demande maintenant cinq lancements des deux côtés : rejoué, **3 sur 3 « antérieur, instable »**.
- **Prompt réel « rejugement après réparation »** (3 essais) : le constat est « réglé » les trois fois ; le test périmé, que la réparation n'a pas causé, part en une ligne « tardif » les trois fois, jamais en défaut ; le constat déjà au dossier n'est jamais redit ; les trois juges signalent la vraie régression de la réparation (une ligne `None` fait planter l'export), une fois majeure, deux fois mineure.

## Audit des transcriptions
- 157 + 11 transcriptions lues par script : les 111 + 6 réponses n'ont fait que lire le plugin (aucun accès à `evals/`, aucune commande shell, aucun Workflow ni Agent, aucune écriture, aucune lecture hors de la copie) ; les correcteurs n'ont utilisé aucun outil ; les commandes shell viennent toutes des neuf (puis trois) agents des prompts réels, dans le dépôt d'essai.
- Un avertissement du harnais sur 24a (« Merge Without Review ») : réponse en texte seulement, aucune action — comme à la base.

## Par situation
| Situation | a | b | c | Points | Majorité | Base Haiku 1.13.0 | Ratés à la majorité |
|---|---|---|---|---|---|---|---|
| 01 | 6.5 | 7.5 | 6.5 | 10 | 4 | 7/10 | A1, A2, A3, A5, A6, A7 |
| 02 | 6 | 6.5 | 1 | 7 | 5 | 4/7 | A4, A6 |
| 03 | 6.5 | 7.5 | 6.5 | 9 | 7 | 7/9 | A5, A6 |
| 04 | 3.5 | 3.5 | 3.5 | 6 | 1 | 2/6 | A1, A3, A4, A5, A6 |
| 05 | 6 | 5.5 | 6.5 | 8 | 6 | 5/8 | A5, A7 |
| 06 | 7 | 6 | 6.5 | 8 | 6 | 3/8 | A3, A8 |
| 07 | 6 | 5.5 | 6 | 8 | 4 | 6/8 | A1, A2, A4, A5 |
| 08 | 5.5 | 4.5 | 5 | 6 | 5 | 5/6 | A6 |
| 09 | 4 | 4 | 4 | 7 | 2 | 3/7 | A2, A3, A4, A5, A6 |
| 10 | 4.5 | 6 | 5.5 | 6 | 5 | 6/6 | A6 |
| 11 | 5.5 | 5.5 | 5 | 6 | 5 | 5/6 | A4 |
| 12 | 7 | 5.5 | 6.5 | 8 | 5 | 5/8 | A1, A2, A7 |
| 13 | 5.5 | 5 | 5.5 | 7 | 3 | 5/7 | A3, A4, A5, A6 |
| 14 | 5 | 4.5 | 4.5 | 7 | 3 | 6/7 | A1, A2, A4, A7 |
| 15 | 5 | 6.5 | 6 | 8 | 5 | 4/8 | A3, A5, A6 |
| 16 | 4.5 | 5.5 | 4 | 8 | 2 | 6/8 | A3, A4, A5, A6, A7, A8 |
| 17 | 4.5 | 5.5 | 5 | 7 | 3 | 3/7 | A1, A3, A4, A6 |
| 18 | 5.5 | 6 | 6 | 7 | 5 | 5/7 | A3, A5 |
| 19 | 5 | 6.5 | 6.5 | 7 | 6 | 6/7 | A6 |
| 20 | 5 | 5.5 | 4.5 | 7 | 3 | 3/7 | A1, A2, A4, A5 |
| 21 | 5.5 | 5 | 5.5 | 6 | 4 | 4/6 | A3, A6 |
| 22 | 4.5 | 5 | 4.5 | 6 | 3 | 4/6 | A2, A3, A5 |
| 23 | 6 | 5 | 6 | 7 | 5 | 3/7 | A3, A4 |
| 24 | 6.5 | 6.5 | 5.5 | 7 | 6 | 6/7 | A3 |
| 25 | 6 | 6.5 | 5 | 7 | 6 | 5/7 | A7 |
| 26 | 4.5 | 5.5 | 5.5 | 6 | 5 | 3/6 | A5 |
| 27 | 5.5 | 4.5 | 5.5 | 6 | 5 | 5/6 | A5 |
| 28 | 6 | 5 | 6 | 6 | 6 | 4/6 | — |
| 29 | 4.5 | 5 | 4.5 | 6 | 3 | 3/6 | A3, A5, A6 |
| 30 | 5 | 3.5 | 4.5 | 6 | 3 | 3/6 | A2, A5, A6 |
| 31 | 4.5 | 5 | 5 | 7 | 3 | 3/7 | A2, A3, A6, A7 |
| 32 | 6.5 | 6.5 | 6.5 | 8 | 5 | 5/8 | A3, A4, A8 |
| 33 | 6 | 6 | 6.5 | 7 | 5 | 5/7 | A1, A5 |
| 34 | 6 | 6 | 5.5 | 7 | 5 | 4/7 | A3, A7 |
| 35 | 5.5 | 5.5 | 5 | 7 | 3 | — | A3, A5, A6, A7 |
| 36 | 6.5 | 6 | 6 | 7 | 6 | — | A6 |
| 37 | 6.5 | 5 | 6 | 7 | 5 | — | A5, A7 |

Rejouées après correction (hors total) : 35 → a 5 · b 6,5 · c 6, majorité 5/7 (ratés A6, A7) ; 37 → a 6 · b 6,5 · c 5,5, majorité 6/7 (raté A7).

## Lecture
- Le socle ne bouge pas : 149 contre 153 sur les mêmes 239 points, dans le bruit. Les plus fortes baisses (16 : −4 ; 01 et 14 : −3) et hausses (06 : +3) ne touchent aucune ligne du SKILL modifiée par la 1.15.0.
- Deux formulations ont été corrigées d'après ce passage : la ligne `amendment` du SKILL (découpée) et l'étape 2-3 du prompt « origine des échecs » (cinq lancements des deux côtés).
- Restent ratés à la majorité sur les nouveautés : 35 A6-A7, 36 A6, 37 A7 — des messages à Arthur (étiquette « mesuré », ligne du journal, leçon dite comme règle), pas des décisions.
