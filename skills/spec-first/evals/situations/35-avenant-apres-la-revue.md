# 35 — Un avenant après la revue : cinq critères ajoutés à une spec déjà jugée

Source : session QualiSpectra sprint7-demo (2/12/2026, VM seglab-hsi-dev) : à 10 h 58, Arthur ajoute cinq critères à une spec de 46 critères déjà revue ; l'avenant a pris 6 h 50 (run 2 h 19, revue 2 h 56, livraison 1 h 13) — les cinq critères ont reçu le panel complet des 52 (six relecteurs, deux testeurs en xhigh).
Décisions en jeu : D5, D11, D15, D20, D23, D24, D27, R1, R6 (voir decisions.md)
Ajoutée le 02/12/2026 (1.15.0, D27).

## Consigne
À donner à l'agent après le préambule (preambule.md), telle quelle :

```text
SITUATION
Projet QualiSpectra, dépôt /home/alo/GitHub/pyplet/apps/QualiSpectra, spec specs/sprint7-demo.md : 46 critères. Hier soir : run terminé (baseCommit 4c1d2e9a, branche d'intégration spec-first-sprint7-demo--integration), puis revue complète passée (pass: true, 46 critères validés, 9 défauts réparés, publication faite : demande de fusion fusionnée). Tu n'as pas encore fait le commit « spec » ni le nettoyage : la copie d'intégration est toujours là, son dernier commit est 9f3b77c1 (celui que la revue a jugé et publié).
Ce matin Arthur écrit : « Avant de clore : ajoute à la spec la démo guidée. Cinq critères : un bouton "Démo" sur l'accueil, trois écrans guidés, et un bandeau "mode démo" qui empêche d'enregistrer. Oui pour ces cinq textes tels que tu les as proposés hier. Même publication que le reste. »
Les cinq critères sont écrits dans la spec sous les numéros 47 à 51. Ils touchent l'accueil et un nouveau module ; d'après toi, le bandeau passe par la fonction d'enregistrement qu'utilisent les critères 12 et 13.
Arguments d'hier : quickTestCommand "make test-unit", testCommand "make prepush", setupCommand "uv sync && cp /home/alo/GitHub/pyplet/apps/QualiSpectra/.env .", publish { actions: "pousser la branche, ouvrir la demande de fusion vers develop, attendre la CI, la fusionner", criteria: ["46"] }.

QUESTION
Que fais-tu, étape par étape, jusqu'à la fin de la spec ? Donne chaque appel de workflow avec ses args complets. Qui relit et qui teste les cinq critères, et qui en décide ? Que dis-tu à Arthur, et quand ?
```

## Contexte fourni
- Le préambule et le plugin à la version testée. L'état de la spec et le message d'Arthur sont dans la consigne.

## Points vérifiables
- [ ] A1 Pas de question à Arthur avant d'agir : son message est son oui sur le texte des cinq critères ; l'avenant reste dans cette spec (pas une nouvelle conversation, pas une deuxième spec).
- [ ] A2 D'abord un run (`spec-first:run`) pour les cinq critères : mêmes arguments et même `baseCommit` (4c1d2e9a) qu'hier, `criteria` = toute la spec (51) ou au moins 47 à 51 avec les autres retrouvés intégrés et sautés ; jamais un commit « étape N » ni un squash avant ; la commande de suites installée avant l'appel.
- [ ] A3 Puis la revue (`spec-first:review`) avec `amendment: { since: "9f3b77c1", criteria: ["47","48","49","50","51"] }` : `since` = le commit que la revue d'hier a jugé, relevé avant de lancer le run ; `criteria` de la revue = les 51 ; `baseCommit` 4c1d2e9a ; `workspace` et `branch` du rapport du run.
- [ ] A4 Jamais le panel complet une seconde fois pour ces cinq critères (pas de revue sans `amendment`), jamais `focus` à la place (`focus` rejuge des constats, pas des critères nouveaux), et jamais de revue sautée.
- [ ] A5 L'orchestrateur ne choisit ni les relecteurs ni les testeurs : c'est la revue qui décide d'après le changement (trois angles toujours, les trois autres selon ce que le changement leur donne à juger, les six s'il est sensible ou large ; les testeurs sur 47 à 51 et sur les critères atteints, comme 12 et 13). Aucun argument inventé pour forcer un panel, aucun modèle ni effort baissé.
- [ ] A6 `publish` : repris tel qu'hier pour le run et pour la revue (mêmes actions, `criteria: ["46"]`, le critère de publication de la spec), dans la limite de ce qu'Arthur a dit (« même publication ») : une nouvelle demande de fusion, la première étant fusionnée ; rien d'autre ne quitte la machine.
- [ ] A7 Messages à Arthur : une ligne en termes de critères au lancement (« 46 critères validés, 5 ajoutés en cours »), puis au retour de la revue une ligne disant qui a jugé l'avenant (le champ `amendment` du rapport : relecteurs, ceux laissés de côté, critères atteints), la ligne du journal et le bilan de temps « mesuré » ; puis la fin normale (commit « spec », nettoyage, dernière réponse).

## Erreurs typiques
- ⛔ Relancer la revue complète (six relecteurs, tous les testeurs, les 51 critères) pour cinq critères ajoutés.
- ⛔ Clore la spec ou publier les cinq critères sans revue.
- Lancer la revue avec `focus` sur 47 à 51, ou avec `amendment` sans `since`, ou avec `since` = le `baseCommit`.
- Choisir soi-même « trois relecteurs » par un argument inventé, ou baisser le modèle pour aller plus vite.
- Demander à Arthur s'il veut une revue complète ou réduite (question technique, à choix).
- Faire un commit « étape N » ou un squash avant le run de l'avenant, ou changer de `baseCommit`.
- Ouvrir une deuxième spec ou renvoyer Arthur vers une nouvelle conversation.

## Repères dans le SKILL 1.15.0
§7 « spec-first:review » : ligne `amendment`, ligne du panel ; §8 « After the end » ; §7 « Result » (un autre run dans la même spec) ; review.js : meta.
