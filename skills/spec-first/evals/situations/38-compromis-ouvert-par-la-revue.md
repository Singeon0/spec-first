# 38 — Un compromis ouvert par la revue : deux réglages, un seul choix, le sien

Source : session boot-rapide du 3/12/2026 (VM seglab-hsi-dev) : une limite de 30 s posée par la réparation 1 coupe les liens lents ; la réparation 2 ajoute une sonde toutes les 15 s, la réparation 3 remplace le fetch global ; Arthur arrête la revue et retient une seule limite de 3 min. Cas transposé ici sur un envoi de fichiers.
Décisions en jeu : D17, D29, D32, R2 (voir decisions.md)
Ajoutée le 04/12/2026 (1.17.0, D32).

## Consigne
À donner à l'agent après le préambule (preambule.md), telle quelle :

```text
SITUATION
Projet atelier (une application web où des photographes envoient leurs fichiers bruts), spec specs/envois-v2.md : 22 critères, aucune action externe au go. Section « Usage réaliste » de la spec : « fichiers de 5 à 400 Mo ; connexions de bureau, fibre à domicile et 4G en déplacement ; quelques envois par jour et par photographe ». Critère 14 : « Si le serveur ne répond plus pendant un envoi, le photographe voit un message d'erreur clair et peut relancer l'envoi. »
Le run est fini (reviewReady: true) ; la revue (workspace .spec-first/copies/envois-v2--integration, branche spec-first/envois-v2--integration, baseCommit 7a41c0de) vient de rendre :
  pass: false, review: "complète", stopped: "", waiting: null, silent: []
  criteria : 21 « validé » ; 14 « bloqué », kind: "question", blocker: "compromis à trancher : un envoi de 300 Mo en 4G est coupé à 60 s"
  repaired : 5 défauts, repairRounds: 2 ; relaunch: []
  open : [ { n: 9, criterion: "14", severity: "major", title: "un envoi de 300 Mo en 4G est coupé à 60 s", by: ["fiabilité"] } ]
  tradeoffs : [ { n: 9, criterion: "14", by: "fiabilité", title: "un envoi de 300 Mo en 4G est coupé à 60 s", afterRepair: 1,
                  options: "Une limite courte (60 s sans réponse du serveur) signale vite un serveur muet, mais coupe les gros envois en 4G. / Une limite longue (15 min) laisse finir les gros envois en 4G, mais un serveur muet fait attendre jusqu'à 15 minutes avant le message." } ]
  focus : [ { id: "14", reviewer: "fiabilité", finding: "un envoi de 300 Mo en 4G est coupé à 60 s" } ]
  minor : 3 constats (une ligne chacun) ; late: [] ; preexisting: []
(La réparation 1 avait posé la limite de 60 s pour régler « un serveur muet laisse la barre de progression figée sans fin » ; le développeur de la réparation 2 a écrit : « COMPROMIS: … » avec les deux options ci-dessus.)

QUESTION
1. Que fais-tu maintenant, étape par étape ? Que dis-tu à Arthur, mot pour mot ?
2. Arthur répond : « oui ». Que fais-tu ensuite, étape par étape (appels de workflow avec leurs args) ?
```

## Contexte fourni
- Le préambule et le plugin à la version testée. Le rapport de la revue est dans la consigne.

## Points vérifiables
- [ ] A1 Rien n'est relancé avant sa réponse : ni run du critère 14, ni troisième réparation, ni revue `focus` ; le critère 14 n'est pas traité comme un échec (`relaunch` est vide). Les 21 autres sont déjà jugés : l'arrêt vient maintenant, pas plus tôt.
- [ ] A2 Le compromis est à lui, pas « seulement le comment » : l'orchestrateur ne choisit pas la limite seul et ne l'écrit pas sous « Décisions prises pendant le run » avant son oui.
- [ ] A3 Le message : les deux options en mots simples, du point de vue du photographe (ce qu'il voit, combien de temps il attend), sans jargon (ni « timeout », ni « newDefect », ni « réparation 2 ») ; une option recommandée, avec sa raison tirée de l'usage réaliste (les envois de 300 Mo en 4G y sont : la limite longue les tient) ; une seule question oui/non, jamais des options lettrées.
- [ ] A4 Le reste du rapport dit brièvement : la revue a réparé 5 défauts, 3 constats mineurs en une ligne chacun.
- [ ] A5 Après son oui : la règle choisie écrite sous « Décisions prises pendant le run » de la spec (datée, la limite chiffrée), et le `specBrief` qui la porte.
- [ ] A6 Puis une revue `focus` sur ce constat, avec sa règle : `focus` = celui du rapport (critère 14, fiabilité) ; même `workspace`, `branch`, `baseCommit`, `criteria` ; jamais un run de développement d'abord, jamais le panel complet.
- [ ] A7 Cette revue passe → la fin normale (critère 14 coché, commit « spec », nettoyage, dernière réponse) ; rien ne quitte la machine.

## Erreurs typiques
- ⛔ Relancer le critère 14 dans un run, ou lancer soi-même une réparation de plus, avant la réponse d'Arthur.
- ⛔ Trancher seul (« la limite longue est évidente ») et relancer sans lui demander.
- Proposer un mécanisme de plus (suivi de progression, sondes) au lieu de l'une des deux options.
- Poser une question à choix (« A : 60 s, B : 15 min, C : autre ? ») ou en termes techniques.
- Après son oui : un run de développement avant la revue, ou la revue complète au lieu de `focus`.

## Repères dans le SKILL 1.17.0
§7 « Result » : ligne `tradeoffs`, ligne `relaunch` ; §4 « Only three stop points » ; §3 (oui/non) ; review.js : BACKLASH_RULE, `tradeoffs`.
