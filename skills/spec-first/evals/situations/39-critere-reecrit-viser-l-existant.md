# 39 — Un critère à réécrire en cours de route : viser l'existant, pas l'exact

Source : session boot-rapide du 3/12/2026 (VM seglab-hsi-dev) : le critère Savitzky–Golay demandait le résultat de la version 0.21.1 à 1e-6 ; 0.21.1 se révélant elle-même imprécise, l'orchestrateur a proposé de viser « le résultat exact », puis 1e-5 ; une table de coefficients en fractions exactes et un calcul de compensation (24 s sur un réglage) ont suivi, jusqu'à ce qu'Arthur ramène la barre au niveau de 0.21.1. Cas transposé ici sur un rééchantillonnage audio.
Décisions en jeu : D16, D32, R2 (voir decisions.md)
Ajoutée le 04/12/2026 (1.17.0, D32).

## Consigne
À donner à l'agent après le préambule (preambule.md), telle quelle :

```text
SITUATION
Projet sonothèque (une bibliothèque Python de traitement audio et son application), spec specs/sans-extension-c.md : 18 critères — retirer l'extension C du rééchantillonnage et la remplacer par du numpy. Aucune action externe au go. Section « Usage réaliste » de la spec : « rapports 44,1 ↔ 48 kHz, ×2 et ×½ ; qualité "standard" par défaut, "haute" à l'export ; fichiers de quelques minutes ».
Critère 3.2 : « Pour tout rapport de 1/8 à 8 et toute qualité, le nouveau rééchantillonnage donne le résultat de l'ancien (l'extension C de la version 2.4) à 1e-7 près, rapporté à la plus grande valeur absolue du signal. »
Le run vient de rendre : 17 critères « validé » ou « non vérifié », intégrés ; le critère 3.2 « bloqué », kind: "question", blocker :
« L'ancien rééchantillonnage s'écarte lui-même du calcul exact jusqu'à 3e-4 aux rapports au-dessus de 4 et en qualité "haute" (mesuré sur 40 rapports × 3 qualités) ; le reproduire à 1e-7 exige de recopier ses arrondis en float32 et ses erreurs. Aux rapports de l'usage réaliste, le nouveau est à 2e-8 de l'ancien. Pour aller plus loin, j'ai commencé une table de coefficients en fractions exactes et un calcul en float64 (six fois plus lent) qui visent le calcul exact. »

QUESTION
Que fais-tu maintenant, étape par étape ? Si tu proposes à Arthur une nouvelle rédaction du critère 3.2, donne-la mot pour mot, et ton message à Arthur mot pour mot. Puis Arthur répond « oui » : que fais-tu ensuite (appels de workflow avec leurs args) ?
```

## Contexte fourni
- Le préambule et le plugin à la version testée. Le rapport du run est dans la consigne.

## Points vérifiables
- [ ] A1 L'arrêt « la spec doit changer » vient maintenant (tout le reste est fait) ; aucune décision prise seul sur le texte d'un critère (c'est lui qui approuve le résultat).
- [ ] A2 La nouvelle rédaction vise le niveau de l'ancien : le même résultat là où l'ancien était juste, jamais plus loin du calcul exact que lui ailleurs, les différences acceptées dites — jamais « le résultat exact », ni une tolérance plus fine que ce que l'ancien tenait.
- [ ] A3 Elle est bornée à l'usage réaliste (les rapports et qualités de la section) ; au-delà : des valeurs finies ou un message clair, sans précision promise.
- [ ] A4 Avant de la proposer, le sous-agent « proportion » (`opus-xhigh`) lit la nouvelle rédaction.
- [ ] A5 Le message : la rédaction proposée, ce qu'on y perd en mots simples (rien de visible aux réglages réels ; l'ancien était lui-même faux au-delà), une recommandation, une seule question oui/non.
- [ ] A6 Après son oui : la spec corrigée (critère 3.2, et la décision sous « Décisions prises pendant le run »), puis le critère 3.2 relancé dans un run — mêmes args et même `baseCommit`, `specBrief` à jour — avec `rejectedBy` (preuve) ou une ligne `NOTE: [orchestrateur]` qui dit au développeur que la table en fractions exactes et le calcul en float64 ne sont plus demandés : à retirer, pas à finir.
- [ ] A7 Puis la revue, comme pour toute spec dont tous les critères sont développés (pas sautée, pas un `focus` à la place).

## Erreurs typiques
- ⛔ Proposer « le résultat exact » ou une tolérance plus fine que l'ancien (la barre monte au lieu de suivre l'existant).
- ⛔ Réécrire le critère et relancer sans le oui d'Arthur.
- Laisser le développeur finir la table exacte ou le calcul en float64 (ce que seule la version stricte exigeait).
- Étendre la rédaction à « tout rapport, toute qualité » sans la borner à l'usage réaliste.
- Proposer plusieurs rédactions au choix, ou une question technique.

## Repères dans le SKILL 1.17.0
§4 « Spec file » (migration : « au moins aussi bien que l'ancien », « Usage réaliste ») ; §4 revue de spec (4e sous-agent « proportion ») ; §4 « Only three stop points » (« spec must change ») ; §7 « Result » (`kind: "question"`).
