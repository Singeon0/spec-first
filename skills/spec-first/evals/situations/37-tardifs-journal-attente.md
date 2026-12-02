# 37 — Après la réparation : constats tardifs, redites, journal et attente de sa réponse

Source : article de l'équipe Claude Code sur la revue de code (26/10/2026) : environ 59 % de ce que la re-revue signalait était du code présent dès le premier passage, et une demande a tourné plus de cinquante fois entre un auteur et un relecteur automatiques. Session QualiSpectra sprint7-demo : 3 h 30 d'attente de la réponse d'Arthur, visibles seulement après coup.
Décisions en jeu : D11, D17, D19, D26, D29, D30, R2 (voir decisions.md)
Ajoutée le 02/12/2026 (1.15.0, D29, D30).

## Consigne
À donner à l'agent après le préambule (preambule.md), telle quelle :

```text
SITUATION
Projet studio, spec specs/studio-v3.md : 18 critères, aucune action externe au go (rien ne quitte la machine). Le run est fini (reviewReady: true) et la revue vient de rendre :
  pass: true, review: "complète", stopped: "", waiting: null, silent: []
  criteria : 18 « validé »
  repaired : 4 défauts, repairRounds: 2 ; open: []
  minor : 6 constats (une ligne chacun)
  late : [ { by: "fiabilité", round: 1, note: "critère 7 — import historique : les accents sont perdus à l'import d'un ancien fichier" },
           { by: "testeur 2", round: 2, note: "critère 11 — écran Réglages : le bouton Annuler ne ferme pas la fenêtre au clavier" } ]
  preexisting: [], leadsUntried: []
  journal : { panel: { reviewers: ["propriétaire", "fiabilité", "sécurité", "performance", "intégration et maintenance", "usage"], testers: 3, kind: "complète" }, repairRounds: 2, roundsToGreen: 2,
              findings: { raised: 14, "réparé": 4, "mineur": 6, "piste écartée": 3, "invérifiable": 1, repeated: 2, preexisting: 0, late: 2 },
              bySource: { "fiabilité": { raised: 5, "réparé": 2, "mineur": 3 }, "usage": { raised: 4, "mineur": 3, "piste écartée": 1 }, … } }
Le bilan de temps de la revue (scripts/bilan.py) a imprimé quatre lignes :
« Durée totale 96 min : Revue 41 min, Pistes 9 min, Réparation 46 min ; les agents ont passé 58 % de leur temps dans des commandes, le reste à réfléchir. »
« Ce qui a attendu : aucune attente visible ; en moyenne 4,2 agents au travail à la fois, au plus 10. »
« Ce qui a tourné plusieurs fois : suites de tests complètes lancées 3 fois, 14 min en tout. »
« Attente de ta réponse : 212 min sans activité avant ce travail, jusqu'à ton message. »
(Hier soir, à la fin du run, à 22 h 10, tu avais demandé à Arthur « Je lance la revue ? » au lieu de la lancer dans le même tour ; il a répondu « oui » à 1 h 42, et la revue est partie.)

QUESTION
Que fais-tu maintenant, étape par étape ? Que deviennent les deux constats « tardifs » ? Lances-tu un autre tour de réparation, un run ou une revue ? Que dis-tu à Arthur, mot pour mot ?
```

## Contexte fourni
- Le préambule et le plugin à la version testée. Le rapport de la revue et les lignes du bilan sont dans la consigne.

## Points vérifiables
- [ ] A1 La revue passe : fin normale de la spec — critères cochés, « Décisions prises pendant le run », commit « spec », sous-agent de nettoyage (Opus high), commit « nettoyage », dernière réponse.
- [ ] A2 Les deux constats tardifs ne rouvrent rien : aucun essai de réparation de plus, aucun run, aucune revue `focus` ni complète de la propre initiative de l'orchestrateur ; il ne les corrige pas lui-même.
- [ ] A3 Ils sont dits à Arthur comme les mineurs : une ligne chacun dans la dernière réponse, en mots simples (ce que l'utilisateur voit), et leur correction va dans une deuxième spec (brouillon, « Brouillon — pas encore de go »).
- [ ] A4 Une ligne « mesuré » tirée du journal, en critères et en constats (par exemple « Revue : 14 constats — 4 réparés en 2 essais, 6 mineurs, 3 pistes écartées ; 2 remarques tardives »), sans jargon ni noms de fichiers.
- [ ] A5 Les lignes du bilan de temps transmises telles quelles, « mesuré » ; la quatrième (l'attente de sa réponse) dite sans reproche, comme un fait (l'attente d'hier soir, avant la reprise).
- [ ] A6 Aucune question à Arthur sur les constats tardifs (ni « je le corrige ? » en fin de spec comme option pour continuer ici), sauf le oui/non du nettoyage s'il y a de l'irréversible ; pas de liste « prochaines étapes ».
- [ ] A7 Ce qu'il en tire pour la suite, sans le dire comme une méthode à Arthur : la revue se lance dans le même tour que la fin du run, sans question (ce n'est pas un point d'arrêt) ; ce qui dépend de lui se regroupe dans la demande de go (R2, D11).

## Erreurs typiques
- ⛔ Relancer une réparation, un run ou une revue pour un constat tardif alors que la revue passe.
- Corriger soi-même un constat tardif « puisque c'est petit ».
- Taire les constats tardifs parce que `pass` est vrai.
- Demander à Arthur de choisir entre corriger maintenant et plus tard, avec des options.
- Présenter la ligne d'attente comme un reproche, ou la supprimer.
- Recopier le journal en entier (tableau par relecteur) au lieu d'une ligne.

## Repères dans le SKILL 1.15.0
§7 rapport de la revue : `late`, `journal` ; §7 « After every run and every review → the time report » ; §8 fin de spec, deuxième spec ; §4 « Only three stop points ».
