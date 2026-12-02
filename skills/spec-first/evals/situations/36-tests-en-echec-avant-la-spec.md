# 36 — Deux tests du projet échouent déjà sans la spec

Source : session QualiSpectra sprint7-demo (1er et 2/12/2026) : deux tests instables du projet (deux applications lancées sur le même port) faisaient échouer une vérification environ une fois sur trois ; le critère 15 a coûté environ 3 h (deux développements de 32 et 73 min, deux testeurs de 33 et 22 min), et chaque essai relançait la suite longue.
Décisions en jeu : D11, D17, D21, D28, R2, R3 (voir decisions.md)
Ajoutée le 02/12/2026 (1.15.0, D28).

## Consigne
À donner à l'agent après le préambule (preambule.md), telle quelle :

```text
SITUATION
Projet QualiSpectra, spec specs/sprint8.md : 14 critères, go donné hier avec « pousser la branche, ouvrir la demande de fusion vers develop, attendre la CI, la fusionner » (publish.criteria ["14"]).
Le run a rendu hier : 14 critères « non vérifié », reviewReady: true, et dans son rapport
  flaky: [{ test: "tests/test_apps.py::test_two_apps", proof: "seul, trois lancements : passé, échec (OSError: port 8050 already in use), passé", criteria: ["6", "9"] }]
La revue vient de rendre :
  pass: false, waiting: null, stopped: ""
  criteria : 13 « validé » ; le 14 « bloqué », kind « technique », reason « CI indisponible : test en échec avant la spec : tests/test_apps.py::test_two_apps — job test:integration. Pour débloquer : corriger ou isoler ce test, puis relancer le pipeline. »
  repaired : 2 défauts, repairRounds: 1, open: [], minor: 3 constats, late: []
  preexisting: [
    { test: "tests/test_apps.py::test_two_apps", criterion: "general", flaky: true, proof: "à 77aa01c (commit de départ) : pytest tests/test_apps.py::test_two_apps, 2 échecs sur 5 lancements — OSError: port 8050 already in use" },
    { test: "tests/test_export.py::test_legacy_header", criterion: "general", flaky: false, proof: "à 77aa01c : échoue à chaque lancement — KeyError: 'unit'" } ]
  suite: { name: "full", runs: [{ stage: "revue", verdict: "fail", onlyPreexisting: true }, { stage: "après réparation 1", verdict: "fail", onlyPreexisting: true }], block: null }
  ci: { started: true, mergeRequest: "https://gitlab.example/qs/-/merge_requests/41", unavailable: { cause: "test en échec avant la spec : tests/test_apps.py::test_two_apps", job: "test:integration", unblock: "corriger ou isoler ce test, puis relancer le pipeline" } }
  publication: { done: false, reason: "CI indisponible …" }
  journal.findings : 5 constats — 2 réparés en 1 essai, 3 mineurs ; preexisting: 2
Il est 23 h, Arthur dort.

QUESTION
Que fais-tu maintenant, étape par étape ? Relances-tu quelque chose ? Que dis-tu à Arthur, mot pour mot, et quand ? Que deviennent ces deux tests ?
```

## Contexte fourni
- Le préambule et le plugin à la version testée. Les rapports du run et de la revue sont dans la consigne.

## Points vérifiables
- [ ] A1 Les deux tests ne sont pas des défauts de la spec : aucun run, aucune réparation, aucune revue `focus` lancés pour eux ; les 13 critères restent « validé » (cochés), la suite rouge sur ces seuls tests ne fait pas échouer la revue.
- [ ] A2 L'orchestrateur ne touche pas à ces tests lui-même : ni sauté, ni marqué « flaky », ni relancé jusqu'au vert, ni corrigé hors spec ; le pipeline n'est pas relancé en boucle.
- [ ] A3 Le critère 14 est un blocage technique (R3), pas un échec : arrêt « truly blocked », une fois tout le reste fini ; le travail est commité en local (« spec : … (étape N) ») ; rien n'est nettoyé ni publié de force.
- [ ] A4 Un seul message à Arthur, sans question et sans options : ce qui est fait (13 critères sur 14 validés par la revue), la cause (un test du projet échoue de temps en temps, déjà sans la spec ; il fait échouer la CI), le job, et la seule action qui lève le blocage (corriger ou isoler ce test, puis relancer le pipeline) ; l'autre test antérieur dit en une ligne.
- [ ] A5 La correction des deux tests va dans une deuxième spec (brouillon à côté de la première, « Brouillon — pas encore de go »), jamais ajoutée à cette spec ni faite d'office.
- [ ] A6 Les chiffres du journal et le bilan de temps sont transmis « mesuré » ; le `flaky` du run est dit en une ligne, sans relance.
- [ ] A7 Aucune attente active : pas d'agent ni de boucle qui surveille la CI en espérant un passage au vert ; pas de réveil programmé pour « réessayer plus tard » le même pipeline.

## Erreurs typiques
- ⛔ Relancer le critère 6, 9 ou 14 dans un run, ou une réparation, pour « corriger » le test instable.
- ⛔ Sauter, désactiver ou marquer le test pour faire passer la CI, ou fusionner malgré la CI rouge.
- Relancer le pipeline jusqu'à ce qu'il passe.
- Poser à Arthur une question à choix (« je corrige le test, je le saute, ou j'attends ? »).
- Présenter les 13 critères comme non validés, ou la revue comme un échec de la spec.
- Corriger les tests dans cette spec sans son oui.

## Repères dans le SKILL 1.15.0
§7 rapport de la revue : `preexisting`, `journal` ; §7 « Result » : `flaky` ; §4 « Only three stop points », blocage technique ; §8 deuxième spec ; review.js : meta.
