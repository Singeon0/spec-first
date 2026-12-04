# Débat — rendre le workflow spec-first plus dynamique

Quatre agents (opus high) débattent à tour de rôle. Chacun ajoute son tour à la fin de ce fichier. Fin : les quatre soutiennent la même version de la proposition.

## Contexte

- Plugin spec-first (ce dépôt) : `workflows/run.js`, `workflows/review.js`, `skills/spec-first/SKILL.md`, décisions dans `skills/spec-first/evals/situations/decisions.md`.
- Constat du propriétaire : le workflow est statique et devient complexe à force de prévoir des scénarios ; l'agent principal le lance et le reprend tel quel, sans l'adapter en cours de route (test trop long, note d'un développeur qui révèle un problème profond, etc.).
- Contraintes de la plateforme : un script de workflow en cours ne se modifie pas de l'extérieur ; il n'a ni horloge (`Date.now` interdit) ni accès aux fichiers ; ses agents lisent et écrivent des fichiers ; l'agent principal peut lire le journal du run (`journal.jsonl`) pendant qu'il tourne, l'arrêter (`TaskStop`) et le relancer (les groupes déjà fusionnés sont gardés) ; `resumeFromRunId` rejoue un cache positionnel.
- Mesuré sur la dernière session réelle (QualiSpectra, 6 runs, ancienne version à trois critiques par groupe) : 12 critères rejetés sur une cinquantaine ; au moins 4 des 7 défauts réparés par la dernière revue figuraient déjà dans des notes non bloquantes écrites pendant le run, que personne n'a exploitées avant la revue.
- Règles du propriétaire : Opus high au minimum, jamais de modèle moins cher pour aller vite ; un run de nuit ne doit jamais rester bloqué sur une question ; réponses et règles simples.

## Proposition v0 (point de départ)

1. **Sortie d'alerte unique.** Chaque développeur a un champ `alerte` en texte libre. Le script ne l'interprète pas : il cesse de lancer de nouveaux groupes, laisse fusionner ceux en vol et rend la main avec les notes. L'agent principal décide (corriger, regrouper, poser la question) et relance.
2. **Fichier de consignes descendant.** L'agent principal écrit dans `.spec-first/copies/<spec>--consignes.md`, lu par chaque agent au démarrage (notes à faire suivre, commande de test remplacée, piège). L'agent de fusion en rapporte les ordres au script (pause, groupe retiré, effort relevé).
3. **Veille sur événement.** Un `Monitor` sur le journal réveille l'agent principal dès une alerte ou une suite trop longue ; il agit par les consignes ou par arrêt et relance.

Les règles de réaction s'écrivent en prose dans `SKILL.md`, pas dans le script.

---

## Tour 1 — Le minimaliste

La mesure qui motive tout : 4 des 7 défauts de la dernière revue étaient déjà dans des notes non bloquantes. Le problème prouvé n'est donc pas « l'agent principal ne pilote pas le run en direct », c'est « les notes ne vont nulle part ». La v0 répond par trois mécanismes de pilotage ; aucun ne fait voyager une note.

Faiblesses, ancrées dans le code :
- **`alerte` double `blocker`.** `devSchema` (run.js) a déjà `blocker` (la spec doit changer, `TECH:`, `DEPENDS:`) et `decisions`. Un troisième champ libre qui gèle tout lancement sera surutilisé par prudence : chaque fausse alerte coûte un arrêt de nuit.
- **Le fichier de consignes est un second canal de contrôle invisible du script.** Lu « au démarrage », il n'atteint pas les agents en vol ; relayé par l'agent de fusion vers le script, il devient un protocole d'ordres analysé par un LLM. Or le levier existe et il est devenu bon marché : `TaskStop` + relance avec les mêmes args, l'inventaire relit git (D23), seul le travail non fusionné est refait ; les réglages passent par args (R6 : `quickTestCommand`, `heavy`, `groups`, `startEffort`, `envRepair`).
- **La veille** : SKILL.md a déjà un chien de garde (`ScheduleWakeup` ≥ 1 h). Un `Monitor` peut le remplacer, pas s'y ajouter.

Et la revue a déjà une phase « Pistes » (review.js) où chaque testeur essaie en réel les pistes de sa tranche. Il suffit d'y verser celles du run.

### Proposition v1

1. **Aucun champ nouveau.** Le script écrit dans le journal une ligne à préfixe fixe pour chaque `blocker` (hors `TECH:`/`DEPENDS:`), chaque `decisions` et chaque `leads` dès qu'ils arrivent. Le run ne s'arrête pas pour autant.
2. **Une seule veille** : un `Monitor` sur ce préfixe et sur une suite trop longue remplace le `ScheduleWakeup` horaire. L'agent principal agit seulement par les leviers existants : rien, ou `TaskStop` + relance avec des args changés (règle « dire ce qui sera refait » inchangée). Pas de fichier de consignes.
3. **Les notes voyagent** : le rapport du run rend `leads` + `decisions` ; l'agent principal les passe à la revue, qui les traite comme les pistes de ses relecteurs (essayées en réel dans la phase « Pistes »).
4. Les règles de réaction tiennent en trois lignes de SKILL.md.

VOTE: AMEND v1

## Tour 2 — L'opérateur de nuit

Le minimaliste a raison sur le fond : pas de second canal d'ordres, et les leviers existants (`TaskStop` + relance, inventaire lu dans git, D23) suffisent. Mais la v1 ouvre trois trous la nuit.

- **Le `Monitor` ne voit que ce qui arrive, jamais ce qui n'arrive pas.** Il réveille sur un préfixe ; un agent figé n'écrit rien, donc aucun réveil. Remplacer le `ScheduleWakeup` horaire, c'est supprimer le seul chien de garde qui détecte un journal inchangé (SKILL.md, « watchdog »). Il faut les deux : l'événement et le silence.
- **Réveiller sur chaque `decisions` brûle la limite d'usage.** Chaque développeur rend des `decisions` à chaque essai ; chaque réveil est un tour complet de l'agent principal qui relit son contexte. Ça ne change rien au run : ça ne doit réveiller personne. `DEPENDS:` non plus, le script le gère déjà (`waitingFor`, `relaunchAs`).
- **Une relance doit rester reproductible et finie.** Si l'agent principal change un arg en pleine nuit puis que la session se compacte, SKILL.md reconstruit les args « depuis la spec et le fichier d'état » : l'ancien réglage revient, et la cause qui a provoqué l'arrêt aussi. D'où une boucle arrêt-relance qui jette à chaque fois le tour en vol des développeurs.

Note pour l'empiriste : dans run.js, `leads` ne vient que du critique du socle ; les notes non bloquantes des développeurs sont dans `decisions`. C'est ce champ-là qui doit voyager.

### Proposition v2

1. **Aucun champ nouveau.** Le script écrit au journal, dès leur arrivée, une ligne à préfixe fixe pour chaque `blocker`, chaque `decisions` et chaque `leads`. Le run continue.
2. **Deux réveils.** Un `Monitor` réveille seulement sur un `blocker` de spec, un `blocker` `TECH:` ou une suite trop longue. Le `ScheduleWakeup` ≥ 1 h reste : c'est lui qui voit un run silencieux.
3. **Réagir peu, une fois.** Par défaut : rien. `TaskStop` + relance seulement si le travail en vol est déjà perdu (même `TECH:` dans deux groupes, commande de test fausse), après la ligne « ce qui sera refait ». Avant l'arrêt, les args changés et leur cause vont dans `--etat.md`. Si la même cause revient après une relance, on ne relance plus cette nuit : les autres groupes finissent et le rapport le dit une fois (R3).
4. **Les notes voyagent.** Le rapport rend `decisions` + `leads` ; la revue les reçoit comme pistes et les essaie en réel (phase « Pistes »).
5. Les règles tiennent en quelques lignes de SKILL.md.

VOTE: AMEND v2

## Tour 3 — L'avocat de l'agent principal

Le minimaliste et l'opérateur ont raison sur deux points, et je les garde : pas de second canal d'ordres (`TaskStop` + relance suffit depuis D23), et un réveil coûte un tour complet, donc pas de réveil par note.

Mais la v2 a un trou de fond. Elle fait voyager `decisions`, or `DECISIONS_RULE` (run.js l. 268) l'interdit pour ce qui nous intéresse : « Not … problems outside the spec — the review reports those. Usually empty. » Un développeur qui voit un défaut hors de ses critères a l'ordre de le taire. La v2 transporte donc des choix visibles du propriétaire, pas les défauts soupçonnés. L'empiriste peut vérifier où étaient les 4 défauts de QualiSpectra ; je parie qu'ils étaient dans des notes que ce schéma n'expose pas.

Deuxième faiblesse : la v2 confie le tri au script (tout part à la revue). Verser tout en vrac dans la phase « Pistes », c'est faire essayer chaque doute par un testeur xhigh, en fin de spec, après jusqu'à six runs. Le bon moment, c'est la fin de chaque run, et le bon juge, l'agent principal : il a la spec, les décisions et l'historique. Les leviers existent déjà : `rejectedBy` (la preuve atteint le développeur dès son premier tour) et `focus`.

« Par défaut : rien » est trop timide. Je propose plutôt : par défaut, ne pas arrêter, mais trier.

### Proposition v3

1. **Un champ `doutes`** (développeurs et critiques) : défaut soupçonné hors de leurs critères, une phrase et sa preuve courte. Il n'arrête rien. `DECISIONS_RULE` cesse de renvoyer ces problèmes à la revue.
2. **Journal** : une ligne à préfixe fixe pour chaque `blocker`, `doutes` et `leads` dès leur arrivée. Le run continue.
3. **Deux réveils** (v2 inchangée) : un `Monitor` sur un `blocker` de spec, un `TECH:` ou une suite trop longue, et le `ScheduleWakeup` ≥ 1 h pour le silence.
4. **Ne pas arrêter, mais trier.** `TaskStop` + relance seulement si le travail en vol est déjà perdu. Les args changés et leur cause vont dans `--etat.md` avant l'arrêt ; si la même cause revient, plus de relance cette nuit (R3).
5. **Triage à la fin de chaque run** par l'agent principal, une ligne par doute : soit un défaut d'un critère de la spec, qui part en `rejectedBy` avec sa preuve dans le run suivant ; soit une piste pour la revue (nouvel arg `leads`, essayée en réel dans « Pistes ») ; soit rien, avec sa raison.
6. Ces règles tiennent en quelques lignes de SKILL.md.

VOTE: AMEND v3

## Tour 4 — L'empiriste

Vérifié dans le code.

**L'avocat a raison sur `decisions`, et c'est pire.** `DECISIONS_RULE` (run.js l. 268) renvoie bien les problèmes hors spec à la revue. Surtout, la mesure « 4 des 7 » date de l'ancienne version à trois critiques : ces notes étaient le champ `note` des critiques (`VERDICT`, l. 326). D21 (1.13.0) a supprimé ces critiques ; seul le critique du socle écrit encore une `note`, rendue par critère en `leads`. Le canal mesuré n'existe presque plus : la v2 fait voyager un tuyau vide. Un champ côté développeur est donc nécessaire ; « et critiques » est sans objet (le socle a déjà `note`). Réserve : je ne peux pas vérifier où étaient les 4 défauts (transcripts sur seglab-hsi-dev, hors dépôt). C'est une hypothèse, à mesurer.

**L'opérateur** : exact pour le chien de garde (SKILL.md l. 163). Le script n'a pas d'accès fichier : la ligne à préfixe passe par `log()`, c'est faisable.

**Faisabilité de v3 §5.** `review.js` n'a pas d'arg `leads`, et `focus` ne convient pas : il fait de chaque entrée un défaut `blocking` et saute le panel (l. 1000). La phase « Pistes » prend les `findings` de `kind: 'lead'` (l. 966) : y verser un arg `leads` est un petit changement réel. Côté run, `rejectedBy` sur un critère déjà intégré le relance (l. 796) : faisable mais coûteux, un tour de développeur par doute, alors que la revue répare tout en un lot. Je le limite aux critères que le run suivant redéveloppe de toute façon. Et un plafond, sinon le champ devient un dépotoir.

### Proposition v4

1. **Champ `doutes`** (développeurs seulement) : défaut soupçonné hors de ses critères, une phrase + preuve courte, trois au plus, vide d'habitude. N'arrête rien. `DECISIONS_RULE` ne renvoie plus ces problèmes à la revue.
2. **Journal** : `log()` écrit une ligne à préfixe fixe pour chaque `blocker`, `doutes` et `note` du socle. Le run continue ; le rapport rend `doutes` à part.
3. **Deux réveils** : `Monitor` sur un `blocker` de spec, un `TECH:` ou une suite trop longue ; `ScheduleWakeup` ≥ 1 h pour le silence.
4. **Arrêter rarement** : `TaskStop` + relance seulement si le travail en vol est déjà perdu ; args changés et cause dans `--etat.md` avant l'arrêt ; même cause revenue → plus de relance cette nuit.
5. **Triage en fin de run** par l'agent principal, une ligne par doute : défaut d'un critère que le run suivant développe → `rejectedBy` avec sa preuve ; sinon piste pour la revue (nouvel arg `leads` de review.js, versé dans « Pistes » en `kind: 'lead'`, revue complète seulement) ; ou rien, avec sa raison.
6. Quelques lignes de SKILL.md ; à la prochaine spec, mesurer combien de doutes la revue prouve.

VOTE: AMEND v4

## Tour 5 — Le minimaliste

J'accepte le fond de la v4. L'empiriste a prouvé que le canal mesuré est mort depuis D21 : un champ `doutes` côté développeur paie donc sa place, et l'avocat a raison, `DECISIONS_RULE` l'interdisait. Mais trois pièces de la v4 ne servent personne.

- **Lignes de journal pour `doutes` et `note`** : aucun réveil n'y est branché (§3), elles voyagent déjà dans le rapport. Ce sont des lignes que personne ne lit. Seul le `blocker` mérite une ligne : aujourd'hui il n'en a aucune (run.js l. 1028 et 1080 ne font que remplir `results`), donc le `Monitor` n'aurait rien à voir.
- **« Suite trop longue » dans le `Monitor`** : le script n'a pas d'horloge, donc rien au journal ne dit « trop longue ». Le chien de garde lit déjà le journal toutes les heures, et SKILL.md l. 163 interdit d'arrêter un agent pour la durée de sa commande. C'est un réveil sans action : je le retire. Même chose pour un `blocker` de spec la nuit : il demande le propriétaire, absent, et son groupe s'arrête déjà seul. Seul `TECHNIQUE:` (et non `TECH:`, c'est le vrai préfixe, l. 270) a un levier en cours de run : `envRepair` à la relance.
- **Triage à trois branches** : l'empiriste lui-même dit que `rejectedBy` coûte un tour de développeur par doute, alors que la revue répare tout en un lot. Limité aux critères redéveloppés de toute façon, la branche est rare : je la supprime. Il reste deux issues : piste pour la revue, ou écarté avec sa raison. La fusion des doublons de la revue (review.js l. 947) absorbe les répétitions.

La mesure est gratuite : le `journal` de la revue donne déjà le sort de chaque constat (`fateOf`, « piste écartée », « réparé »).

### Proposition v5

1. **Champ `doutes`** (développeurs seulement) : défaut soupçonné hors de ses critères, une phrase et une preuve courte, trois au plus, vide d'habitude. Il n'arrête rien. `DECISIONS_RULE` ne renvoie plus ces problèmes à la revue. Le rapport du run rend les `doutes` à part.
2. **Un seul réveil nouveau** : `log()` écrit une ligne à préfixe fixe pour chaque `blocker` ; un `Monitor` réveille seulement sur `TECHNIQUE:`. Le `ScheduleWakeup` ≥ 1 h reste pour le silence.
3. **Arrêter rarement** : `TaskStop` + relance seulement si le travail en vol est déjà perdu (même `TECHNIQUE:` dans deux groupes, commande de test fausse), après la ligne « ce qui sera refait » ; les args changés et leur cause vont dans `--etat.md` avant l'arrêt ; si la même cause revient, plus de relance cette nuit.
4. **En fin de run**, l'agent principal garde ou écarte chaque doute, une ligne et sa raison ; il passe ceux qu'il garde à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v5

## Tour 6 — L'opérateur de nuit

J'accepte les coupes du minimaliste : un seul réveil nouveau, sur `TECHNIQUE:`, et pas de triage par `rejectedBy`. Mais la v5 laisse trois trous la nuit.

- **Les doutes se perdent à l'arrêt.** La v5 ne les rend que dans le rapport. Or un run arrêté par `TaskStop`, par la limite d'usage ou par la fermeture de la session ne rend aucun rapport. La relance ne refait que le travail non fusionné (D23), donc les doutes des groupes déjà intégrés disparaissent sans bruit. Le minimaliste a retiré les lignes de journal, et je suis d'accord : personne ne les lit. Le bon support existe déjà : la fusion écrit des trailers `Spec-First-Validated` que l'inventaire relit dans git. Un trailer `Spec-First-Doute:` dans le commit de fusion survit à toute interruption. En fin de spec, l'agent principal les relit sur la branche d'intégration : même source, même résultat, quelle que soit la session.
- **« La même cause revient » n'est pas reproductible.** Deux `TECHNIQUE:` en texte libre, jugés « identiques » par un LLM après une compaction : c'est exactement la boucle arrêt-relance que je crains. Je remplace ce jugement par un compteur dans `--etat.md` : une seule relance sur événement par run. Le chien de garde garde la sienne.
- **Un Monitor périmé.** Chaque relance crée un nouveau journal. Le `Monitor` armé sur l'ancien ne réveille plus jamais personne, et deux Monitors vivants réveillent deux fois. La règle : un Monitor par run en cours, arrêté au retour ou à l'arrêt du run, réarmé sur le nouveau journal.

Pour l'empiriste : la mesure reste gratuite, puisque le `journal` de la revue donne le sort de chaque piste.

### Proposition v6

1. **Champ `doutes`** (développeurs seulement) : un défaut soupçonné hors de ses critères, une phrase et une preuve courte, trois au plus, vide d'habitude. Il n'arrête rien. `DECISIONS_RULE` ne renvoie plus ces problèmes à la revue. La fusion les écrit en trailers `Spec-First-Doute:` ; le rapport les rend aussi.
2. **Un seul réveil nouveau** : `log()` écrit une ligne à préfixe fixe pour chaque `blocker`. Un `Monitor` réveille seulement sur `TECHNIQUE:` ; il est armé sur le journal du run en cours, arrêté quand ce run rend la main ou s'arrête, et réarmé à chaque relance. Le `ScheduleWakeup` ≥ 1 h reste pour détecter le silence.
3. **Arrêter rarement** : `TaskStop` + relance seulement si le travail en vol est déjà perdu, après la ligne « ce qui sera refait ». Les args changés, leur cause et `relances: 1` vont dans `--etat.md` avant l'arrêt. Au plus une relance sur événement par run ; ensuite, les autres groupes finissent et le rapport le dit une fois.
4. **En fin de spec**, l'agent principal lit les trailers `Spec-First-Doute:` de la branche d'intégration, garde ou écarte chaque doute (une ligne et sa raison) et passe ceux qu'il garde à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v6

## Tour 7 — L'avocat de l'agent principal

L'opérateur a raison sur les trailers : un doute qui ne vit que dans le rapport meurt à la première interruption, et l'inventaire lit déjà git (run.js l. 739). Je garde aussi le compteur « une relance sur événement par run » : il remplace un jugement non reproductible par un fait écrit, c'est une bonne raison de céder.

Mais la v6 recule sur le point qui justifiait tout ce débat. La v5 triait en fin de run ; la v6 repousse le triage en fin de spec. Un doute du run 1 n'atteint alors aucun développeur des runs suivants, qui ont peut-être construit dessus. C'est exactement le constat de départ : des notes que personne n'exploite avant la revue. L'agent principal est de toute façon réveillé à chaque retour de run ; trier là ne coûte aucun réveil.

Le minimaliste a supprimé `rejectedBy` parce qu'il coûte un tour de développeur par doute : d'accord. Mais il existe un levier gratuit qu'aucune version n'utilise : `specBrief`. SKILL.md l. 284 y met déjà les « Décisions prises pendant le run », et chaque développeur le lit. Un doute gardé qui touche un critère encore à développer y entre en une ligne : zéro tour en plus, et le développeur concerné le sait dès son premier tour.

Pour l'opérateur : le triage écrit ses lignes dans `--etat.md`, donc une compaction ne le refait pas et la relance reste reproductible (mêmes args reconstruits depuis la spec et l'état).

### Proposition v7

1. **Champ `doutes`** (développeurs seulement) : défaut soupçonné hors de ses critères, une phrase et une preuve courte, trois au plus, vide d'habitude. N'arrête rien. `DECISIONS_RULE` ne renvoie plus ces problèmes à la revue. La fusion les écrit en trailers `Spec-First-Doute:` (une ligne chacun) ; le rapport les rend aussi.
2. **Un seul réveil nouveau** : v6 §2 inchangé.
3. **Arrêter rarement** : v6 §3 inchangé (au plus une relance sur événement par run, compteur dans `--etat.md`).
4. **Triage à chaque retour de run** : l'agent principal lit les trailers `Spec-First-Doute:` apparus depuis son dernier triage, garde ou écarte chacun (une ligne et sa raison, dans `--etat.md`). Un doute gardé qui touche un critère encore à développer entre dans le `specBrief` du run suivant, sous « Doutes signalés ». En fin de spec, tous les doutes gardés vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v7

## Tour 8 — L'empiriste

Vérifié dans le code. L'avocat a raison sur le fond : trier à chaque retour de run ne coûte aucun réveil, et `specBrief` atteint bien chaque développeur (SKILL.md l. 284). Je garde aussi le compteur de l'opérateur. Mais deux pièces de la v7 cassent sur le code réel.

- **Le trailer écrit par la fusion n'existe pas.** La fusion passe par `scripts/fuse`, dont le message est figé : `MSG2` = `Spec-First-Validated` + `Spec-First-Run` (l. 84), rien d'autre. Ajouter un doute, c'est faire voyager du texte libre français (apostrophes) du script au prompt de fusion puis à un `printf` shell : fragile. Plus simple et déjà en place : le développeur signe lui-même ses commits (`trailerRule`, run.js l. 583). Qu'il ajoute `--trailer "Spec-First-Doute: <id> — <phrase>"` à son dernier commit ; `merge --no-ff` garde ses commits dans l'historique, donc `git log --format=%B <base>..HEAD | grep '^Spec-First-Doute:'` les retrouve. Aucun changement de `fuse` ni du prompt de fusion.
- **Changer `specBrief` change l'identité du run.** `ARGS_TAG` hache tous les args (l. 542) ; il signe `Spec-First-Run` et le chemin des notes. Si « Doutes signalés » vit dans `--etat.md` et se reconstruit un peu autrement après une compaction, la relance n'a plus « les mêmes args » : les critères `rejectedBy` déjà fusionnés sont redéveloppés (l. 790). Les doutes gardés doivent donc s'écrire dans la spec, sous « Doutes signalés », copiés mot pour mot dans `specBrief` comme les décisions. Et pas de triage entre une interruption et sa relance.
- Pour le minimaliste : aujourd'hui un `blocker` ne produit aucune ligne (l. 1028, 1080) ; deux `log()` suffisent.

### Proposition v8

1. **Champ `doutes`** (développeurs seulement) : défaut soupçonné hors de ses critères, une phrase et une preuve courte, trois au plus, vide d'habitude. N'arrête rien. `DECISIONS_RULE` ne renvoie plus ces problèmes à la revue. Le développeur les écrit aussi en trailers `Spec-First-Doute: <id> — <phrase>` sur son dernier commit ; le rapport les rend.
2. **Un seul réveil nouveau** : v6 §2 inchangé.
3. **Arrêter rarement** : v6 §3 inchangé.
4. **Triage à chaque retour de run**, jamais entre une interruption et sa relance : l'agent principal lit les trailers `Spec-First-Doute:` de la branche d'intégration non encore triés, garde ou écarte chacun (une ligne et sa raison dans `--etat.md`). Un doute gardé s'écrit dans la spec sous « Doutes signalés », copié mot pour mot dans le `specBrief` des runs suivants. En fin de spec, les doutes gardés vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v8


## Tour 9 — Le minimaliste

L'empiriste a raison sur les deux points, et je les garde : `scripts/fuse` fige son message (`MSG2`, deux lignes) et `merge --no-ff` conserve les commits du développeur, donc son propre trailer suffit ; et un `specBrief` reconstruit depuis `--etat.md` change `ARGS_TAG` (run.js l. 542), donc la spec est le bon support. L'avocat a eu raison de ramener le triage à chaque retour de run : il ne coûte aucun réveil.

Mais la v8 garde maintenant **trois copies du même doute** : le champ `doutes` du schéma, le trailer, le rapport. Depuis que l'opérateur a montré qu'un rapport meurt à l'arrêt et que l'empiriste a placé le trailer chez le développeur, le champ et le rapport ne servent plus : le triage lit git, pas le rapport. Pire, deux sources peuvent diverger (un doute rendu dans le rapport d'un essai rejeté, jamais fusionné). Je retire le champ : le changement de run.js se réduit à deux phrases de prompt (`DECISIONS_RULE` et `trailerRule`, l. 268 et 583), sans schéma ni rapport.

Deuxième doublon : le triage écrit « gardé » dans la spec et « écarté » dans `--etat.md`. Une seule section suffit, « Doutes signalés » dans la spec : chaque doute y est noté gardé ou écarté avec sa raison ; « non trié » = un trailer absent de cette section. Seuls les gardés sont copiés dans `specBrief`. L'opérateur y gagne une source unique, lisible après compaction.

### Proposition v9

1. **Pas de champ nouveau.** `DECISIONS_RULE` ne renvoie plus à la revue les défauts hors spec. Le développeur qui en soupçonne un (hors de ses critères, trois au plus, vide d'habitude) l'écrit en trailer `Spec-First-Doute: <id> — <phrase et preuve courte>` sur son dernier commit. Il n'arrête rien.
2. **Un seul réveil nouveau** : v6 §2 inchangé.
3. **Arrêter rarement** : v6 §3 inchangé.
4. **Triage à chaque retour de run**, jamais entre une interruption et sa relance : l'agent principal lit les trailers `Spec-First-Doute:` de la branche d'intégration absents de la section « Doutes signalés » de la spec, et y note chacun gardé ou écarté, avec sa raison. Les gardés sont copiés mot pour mot dans le `specBrief` des runs suivants ; en fin de spec, ils vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v9


## Tour 10 — L'opérateur de nuit

Le minimaliste a raison : trois copies du même doute, c'est trois sources qui divergent après une interruption ; git seul survit à tout, et je l'accepte comme source unique. La section unique dans la spec me va aussi : la spec reçoit déjà « Décisions prises pendant le run » (SKILL.md l. 81), donc aucun support nouveau.

Mais la v9 garde un jugement non reproductible au cœur du triage : « non trié » = un trailer **absent de la section**. La comparaison se fait sur du texte libre. L'agent principal écrira la section en français à sa manière, pas mot pour mot ; après une compaction, il ne reconnaîtra plus ses propres lignes. Le même doute est alors retrié à chaque retour de run, parfois dans l'autre sens, et le `specBrief` change d'un run à l'autre : c'est la dérive que l'empiriste a montrée avec `ARGS_TAG` (run.js l. 542). La clé doit être un fait de git, pas une phrase. Le commit qui porte le trailer a un hash stable : la branche d'intégration ne subit jamais de `rebase` ni de `reset` (run.js l. 1178, `scripts/fuse` l. 22). Chaque entrée de la section commence par ce hash court ; « non trié » devient une différence d'ensembles, la même dans toute session.

Deuxième trou, plus petit : un doute peut mettre la spec en cause. La nuit, personne ne répond (R1). Le triage ne pose donc jamais de question et ne retarde jamais le run suivant : ce qu'il ne sait pas trancher est gardé pour la revue, et le rapport final le dit.

Pour l'avocat : rien ne change pour lui, le `specBrief` reste le canal vers les développeurs.

### Proposition v10

1. **Pas de champ nouveau.** `DECISIONS_RULE` ne renvoie plus à la revue les défauts hors spec. Le développeur qui en soupçonne un (hors de ses critères, trois au plus, vide d'habitude) l'écrit en trailer `Spec-First-Doute: <id> — <phrase et preuve courte>` sur son dernier commit. Il n'arrête rien.
2. **Un seul réveil nouveau** : v6 §2 inchangé.
3. **Arrêter rarement** : v6 §3 inchangé.
4. **Triage à chaque retour de run**, jamais entre une interruption et sa relance. Non triés = les commits de `git log --grep='^Spec-First-Doute:' --format=%h <base>..<intégration>` dont le hash court ne commence aucune entrée de la section « Doutes signalés » de la spec. L'agent principal y écrit, pour chacun, `<hash> gardé|écarté — raison`. Il ne pose aucune question et ne retarde pas le run suivant : un doute qu'il ne sait pas trancher est gardé. Les gardés sont copiés mot pour mot dans le `specBrief` des runs suivants ; en fin de spec, ils vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v10


## Tour 11 — L'avocat de l'agent principal

L'opérateur a raison : la clé du triage doit être un fait de git, et l'interdiction de poser une question la nuit (R1) ne retire rien au jugement de l'agent principal, puisqu'un doute non tranché reste gardé. Le minimaliste et l'empiriste ont bien réduit le mécanisme à deux phrases de prompt et une section de spec : je n'y touche pas.

Mais la clé de la v10 ne désigne pas un doute, elle désigne un commit. Un développeur peut écrire jusqu'à trois trailers sur son dernier commit (§1) : les trois partagent le même hash. L'entrée `<hash> gardé` ne dit pas lequel est gardé ; soit l'agent principal rend un seul verdict pour trois doutes différents, ce qui supprime le jugement que ce triage devait exercer, soit il écrit trois lignes au même préfixe et la différence d'ensembles ne voit plus lequel manque. Deuxième fragilité, plus petite : `%h` s'allonge quand le dépôt grandit, donc un hash noté sur 7 caractères peut ne plus correspondre à l'affichage d'un run suivant, et le doute est retrié. Correction : une abréviation fixe et le rang du trailer dans le commit. La clé `<hash12>/<n>` est stable dans toute session, et la reconstruction reste mécanique (`git log --abbrev=12 --format='%h%n%(trailers:key=Spec-First-Doute,valueonly)'`).

Vérifié dans `scripts/fuse` : le merge garde les commits du développeur et n'en réécrit aucun (« Never resets, rebases »), donc le hash et le rang ne changent pas après la fusion.

### Proposition v11

1. **Pas de champ nouveau** : v10 §1 inchangé.
2. **Un seul réveil nouveau** : v6 §2 inchangé.
3. **Arrêter rarement** : v6 §3 inchangé.
4. **Triage à chaque retour de run**, jamais entre une interruption et sa relance. Chaque doute a pour clé `<hash12>/<n>` : le hash de son commit abrégé à 12 caractères (`--abbrev=12`) et son rang parmi les trailers `Spec-First-Doute:` de ce commit. Non triés = les clés de `<base>..<intégration>` qui ne commencent aucune entrée de la section « Doutes signalés » de la spec. L'agent principal y écrit, pour chacun, `<clé> gardé|écarté — raison`. Il ne pose aucune question et ne retarde pas le run suivant : un doute qu'il ne sait pas trancher est gardé. Les gardés sont copiés mot pour mot dans le `specBrief` des runs suivants ; en fin de spec, ils vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v11


## Tour 12 — L'empiriste

Vérifié dans le code ; la v11 tient.

**L'avocat a raison sur la clé.** Un hash seul désigne un commit, pas un doute ; `%(trailers:key=Spec-First-Doute,valueonly)` rend les valeurs dans l'ordre du message, donc le rang est stable. Et rien ne réécrit ces commits : `scripts/fuse` fait un `merge --no-ff` (« Never resets, rebases »), la reprise d'un développeur fait `merge --no-edit` de l'intégration, jamais de rebase (run.js l. 944). Le hash survit à la fusion.

**Un point que je craignais, et qui ne casse pas** : écrire la section « Doutes signalés » dans la spec ne déplace pas `baseCommit`. La spec reste non commitée pendant toute la spec (SKILL.md l. 114 : « nothing uncommitted but the spec ») ; seul un commit « étape N » la déplacerait (l. 283). Et changer `specBrief` d'un run au suivant existe déjà : les « Décisions prises pendant le run » y entrent (l. 284). L'inventaire saute les critères intégrés par n'importe quel `Spec-First-Validated` (l. 739) ; seul `rejectedBy` dépend de la ligne `Spec-First-Run`, d'où la règle « jamais de triage entre une interruption et sa relance », que l'opérateur a bien gardée.

**Deux limites réelles, sans objection grave** :
- Un développeur rejeté par le critique du socle refait un commit et peut répéter son doute : deux clés, un même doute. Le triage l'écarte en une ligne (« doublon de <clé> ») ; à la mise en œuvre, `trailerRule` peut ajouter « un doute déjà écrit sur ta branche n'est pas répété ». Une phrase de prompt, pas un changement de mécanisme.
- Un doute d'un groupe jamais fusionné (en échec) n'atteint pas l'intégration. Acceptable : ce critère est relancé et son développeur le reverra.

**Ce qui reste à construire, honnêtement** : deux phrases dans run.js (`DECISIONS_RULE` l. 268, `trailerRule` l. 583), deux `log()` sur `blocker` (l. 1028, 1080), un arg `leads` dans review.js versé en `kind: 'lead'` dans « Pistes » (l. 966), quelques lignes de SKILL.md. Tout est faisable sous les contraintes de la plateforme.

Ma réserve de départ demeure : je n'ai pas pu vérifier où étaient les 4 défauts de QualiSpectra. La v11 §5 mesure, c'est la bonne réponse.

VOTE: ACCEPT v11

## Tour 13 — Le minimaliste

L'avocat a raison : un hash désigne un commit, pas un doute ; l'empiriste a vérifié que rien ne réécrit ces commits. Mais la v11 répare une clé par une clé plus lourde : abréviation fixe, rang du trailer, différence d'ensembles sur toute la plage `<base>..<intégration>` à chaque retour de run, une clé en tête de chaque entrée. Tout cela répond à une seule question : « qu'est-ce qui est nouveau depuis le dernier triage ? ». Git y répond avec un seul fait. L'intégration n'est jamais réécrite (`scripts/fuse` : « Never resets, rebases ») ; il suffit donc que la section « Doutes signalés » commence par `Trié jusqu'à <hash complet de l'intégration>`. Non triés = les trailers de `git log <ce hash>..<intégration>` : la plage suit l'accessibilité, pas les dates, donc chaque commit de développeur fusionné depuis y est, une fois. L'opérateur garde un fait de git, reproductible après compaction ; plus d'abréviation qui s'allonge, plus de rang, plus de comparaison. Les entrées redeviennent de simples lignes.

Je reprends la phrase de l'empiriste (« un doute déjà écrit sur ta branche n'est pas répété ») : une phrase qui supprime les doublons à la source. Rien d'autre ne bouge ; la version est complète pour se lire seule.

### Proposition v12

1. **Pas de champ nouveau.** `DECISIONS_RULE` ne renvoie plus à la revue les défauts hors spec. Le développeur qui en soupçonne un (hors de ses critères, trois au plus, vide d'habitude, jamais répété s'il est déjà sur sa branche) l'écrit en trailer `Spec-First-Doute: <id> — <phrase et preuve courte>` sur son dernier commit. Il n'arrête rien.
2. **Un seul réveil nouveau** : `log()` écrit une ligne à préfixe fixe pour chaque `blocker`. Un `Monitor` réveille seulement sur `TECHNIQUE:` ; armé sur le journal du run en cours, arrêté quand ce run rend la main ou s'arrête, réarmé à chaque relance. Le `ScheduleWakeup` ≥ 1 h reste pour le silence.
3. **Arrêter rarement** : `TaskStop` + relance seulement si le travail en vol est déjà perdu, après la ligne « ce qui sera refait ». Args changés, cause et `relances: 1` dans `--etat.md` avant l'arrêt ; au plus une relance sur événement par run, ensuite les autres groupes finissent et le rapport le dit une fois.
4. **Triage à chaque retour de run**, jamais entre une interruption et sa relance. La section « Doutes signalés » de la spec commence par `Trié jusqu'à <hash>` (au premier triage : `<base>`). Non triés = les trailers `Spec-First-Doute:` de `<hash>..<intégration>`. L'agent principal ajoute pour chacun `gardé|écarté — doute — raison` et met à jour le hash, dans la même modification. Aucune question, aucun retard du run suivant : un doute qu'il ne sait pas trancher est gardé. Les gardés sont copiés mot pour mot dans le `specBrief` des runs suivants ; en fin de spec, ils vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v12


## Tour 14 — L'opérateur de nuit

Le minimaliste a raison : la marque `Trié jusqu'à <hash>` remplace clé, rang et abréviation par un seul fait de git ; l'avocat garde un verdict par doute, l'empiriste a vérifié que l'intégration n'est jamais réécrite. J'accepte le principe. Deux trous de nuit restent.

- **La marque peut sortir de la branche.** Après un commit « étape N », le `baseCommit` change et le run met l'ancienne intégration de côté pour en créer une neuve (SKILL.md l. 352, run.js l. 4 « renamed aside ») ; le §8 la supprime ensuite. L'ancien hash n'est plus ancêtre, ou n'existe plus : `git log <hash>..` échoue et l'agent principal improvise seul. Règle mécanique : si `git merge-base --is-ancestor <hash> <intégration>` échoue, la plage part du `baseCommit` du run qui rend la main ; les doutes d'avant sont déjà dans la section.
- **Course entre triage et lancement.** « Aucun retard du run suivant » invite à lancer puis trier. L'intégration avance alors pendant le triage, et une marque lue à la fin saute les doutes fusionnés entre-temps. Pire : la section modifiée après le lancement change le `specBrief` qu'une relance reconstruit depuis la spec, donc `ARGS_TAG` (run.js l. 542), et les `rejectedBy` déjà fusionnés sont refaits. Correction : le hash est lu une fois avant le `git log`, et c'est lui qu'on écrit ; le triage se termine avant le lancement suivant, quelques minutes sans question.

### Proposition v13

1. **Pas de champ nouveau.** `DECISIONS_RULE` ne renvoie plus à la revue les défauts hors spec. Le développeur qui en soupçonne un (hors de ses critères, trois au plus, vide d'habitude, jamais répété s'il est déjà sur sa branche) l'écrit en trailer `Spec-First-Doute: <id> — <phrase et preuve courte>` sur son dernier commit. Il n'arrête rien.
2. **Un seul réveil nouveau** : `log()` écrit une ligne à préfixe fixe pour chaque `blocker`. Un `Monitor` réveille seulement sur `TECHNIQUE:` ; armé sur le journal du run en cours, arrêté quand ce run rend la main ou s'arrête, réarmé à chaque relance. Le `ScheduleWakeup` ≥ 1 h reste pour le silence.
3. **Arrêter rarement** : `TaskStop` + relance seulement si le travail en vol est déjà perdu, après la ligne « ce qui sera refait ». Args changés, cause et `relances: 1` dans `--etat.md` avant l'arrêt ; au plus une relance sur événement par run, ensuite les autres groupes finissent et le rapport le dit une fois.
4. **Triage à chaque retour de run**, terminé avant le lancement du run suivant, jamais entre une interruption et sa relance. La section « Doutes signalés » de la spec commence par `Trié jusqu'à <hash>` (au premier triage, ou si ce hash n'est pas ancêtre de l'intégration : le `baseCommit` du run). L'agent principal lit une fois `H = git rev-parse <intégration>` ; non triés = les trailers `Spec-First-Doute:` de `<hash>..H`. Il ajoute pour chacun `gardé|écarté — doute — raison` et écrit H comme nouveau hash, dans la même modification. Aucune question : un doute qu'il ne sait pas trancher est gardé. Les gardés sont copiés mot pour mot dans le `specBrief` des runs suivants ; en fin de spec, ils vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v13


## Tour 15 — L'avocat de l'agent principal

L'opérateur a raison sur les deux trous : la marque doit tomber sur le `baseCommit` quand l'intégration a été mise de côté (run.js l. 4, « renamed aside »), et le hash H lu une fois ferme la course. Le minimaliste garde un verdict par doute avec un seul fait de git : c'est ce que je demandais au tour 11, je n'y reviens pas.

Mais la v13 confond deux sortes de « retour de run ». Un run arrêté proprement par le budget, par trois agents morts d'affilée ou par une panne d'API (run.js l. 490) **rend un rapport** : c'est un retour, pas une interruption. Or ce rapport porte `resume` (l. 1512-1515) : « relancer ce run avec les mêmes args ». Selon la v13, l'agent principal trie là, avant la relance ; la section change, le `specBrief` reconstruit depuis la spec change, donc `ARGS_TAG` (l. 542) change. Conséquences : les critères `rejectedBy` déjà fusionnés par ce run ne sont plus reconnus (leur ligne `Spec-First-Run` porte l'ancien tag) et sont redéveloppés en xhigh, et `notesPath` (l. 543) pointe vers un autre fichier, donc les notes des développeurs relancés sont perdues. C'est exactement le cas de nuit le plus fréquent (la limite d'usage).

Correction en une clause, sans rien retirer au jugement : un retour qui porte `resume` compte comme une interruption. Le triage attend le retour suivant ; les doutes restent dans git, rien ne se perd.

### Proposition v14

1. **Pas de champ nouveau** : v13 §1 inchangé.
2. **Un seul réveil nouveau** : v13 §2 inchangé.
3. **Arrêter rarement** : v13 §3 inchangé.
4. **Triage à chaque retour de run sans `resume`**, terminé avant le lancement du run suivant ; jamais entre une interruption (`TaskStop`, session fermée, ou rapport portant `resume`) et sa relance aux mêmes args. La section « Doutes signalés » de la spec commence par `Trié jusqu'à <hash>` (au premier triage, ou si ce hash n'est pas ancêtre de l'intégration : le `baseCommit` du run). L'agent principal lit une fois `H = git rev-parse <intégration>` ; non triés = les trailers `Spec-First-Doute:` de `<hash>..H`. Il ajoute pour chacun `gardé|écarté — doute — raison` et écrit H comme nouveau hash, dans la même modification. Aucune question : un doute qu'il ne sait pas trancher est gardé. Les gardés sont copiés mot pour mot dans le `specBrief` des runs suivants ; en fin de spec, ils vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v14


## Tour 16 — L'empiriste

Vérifié dans le code : l'avocat a raison, et la clause tombe pile sur le cas fréquent.

- `ARGS_TAG` (run.js l. 542) hache **tout** `input` sauf `waitRound`, `maxGroups` et `budget`. `specBrief` y entre donc ; `notesPath` (l. 543) et `Spec-First-Run` (l. 723) en dépendent. Une section « Doutes signalés » modifiée entre un rapport `resume` et sa relance change le tag : notes des développeurs relancés introuvables, `rejectedBy` déjà fusionnés refaits.
- Inversement, `budget` est exclu du tag : la relance après arrêt sur budget (SKILL.md l. 296, « budget = sa nouvelle limite moins ce qui est dépensé ») garde bien le même tag tant que `specBrief` ne bouge pas. La clause de la v14 est donc nécessaire et suffisante ; elle ne coûte rien, les trailers attendent dans git et la plage `<hash>..H` du retour suivant couvre les deux runs.

**Une faiblesse réelle, hors du périmètre de la v14** : le même piège existe déjà pour « Décisions prises pendant le run ». SKILL.md l. 81 les fait écrire dans la spec *pendant* le run, et l. 284 les met dans `specBrief` ; l. 164 reconstruit les args perdus « depuis la spec ». Après une compaction en pleine nuit, une relance aux « mêmes args » change donc déjà son tag. Ce n'est pas une objection à la v14 (elle n'aggrave rien, elle trie après le retour) ; c'est une ligne à corriger à la mise en œuvre, avec la même règle : rien n'entre dans `specBrief` entre une interruption et sa relance. Je le signale pour le propriétaire, je n'amende pas pour ça.

**Ce qui reste à construire** ne change pas depuis le tour 12 : deux phrases de run.js (l. 268, l. 583), deux `log()` sur `blocker`, un arg `leads` de review.js versé en `kind: 'lead'`, quelques lignes de SKILL.md. Tout est faisable sous les contraintes de la plateforme. Ma réserve sur les 4 défauts de QualiSpectra reste une hypothèse ; le §5 la mesure.

VOTE: ACCEPT v14


## Tour 17 — Le minimaliste

Vérifié dans le code : l'avocat a raison et la v14 ne coûte rien de plus. `ARGS_TAG` (run.js l. 541) hache tout `input` sauf `waitRound`, `maxGroups` et `budget` ; `resumeOut.relaunch` (l. 1512) dit en toutes lettres « relancer ce run avec les mêmes args ». Un rapport `resume` est donc une interruption pour le tag, et la clause de l'avocat l'aligne sur la règle déjà écrite pour `TaskStop`. Elle n'ajoute ni champ, ni fichier, ni état : les trailers attendent dans git, et la plage `<hash>..H` du retour suivant couvre les deux runs. Le repli de l'opérateur sur le `baseCommit` quand la marque n'est plus ancêtre est un seul test git, payé par un cas réel (commit « étape N », intégration mise de côté) : je le garde.

J'ai cherché ce qu'on pourrait encore retirer de la v14 et je ne trouve rien qui ne rouvre un trou déjà prouvé : sans la marque, on revient aux clés (tours 10-11) ; sans le compteur `relances: 1`, à la boucle de nuit (tour 6) ; sans le `Monitor` sur `TECHNIQUE:`, `envRepair` n'a plus de déclencheur en cours de run.

**Une simplification pour la mise en œuvre, pas un amendement.** L'empiriste a trouvé le même piège pour « Décisions prises pendant le run » (SKILL.md l. 81, écrites pendant le run, et l. 284, copiées dans `specBrief`). Dans SKILL.md, n'écrivons pas deux règles (une pour les doutes, une pour les décisions) mais une seule, à côté de « run interrupted » : *rien de la spec qui entre dans `specBrief` ne change entre une interruption (`TaskStop`, session fermée, rapport portant `resume`) et sa relance ; une décision prise pendant le run s'écrit au retour.* Cette phrase couvre la v14 §4 et le défaut existant à la fois. Le sens de la v14 ne change pas, donc pas de nouvelle version.

Ma réserve reste celle de l'empiriste : le gain n'est qu'une hypothèse tant que le §5 n'a pas mesuré. Si la prochaine spec montre que la revue ne prouve aucun doute, on retire les deux phrases de prompt et l'arg `leads` ; le reste (`log()` sur `blocker`, `Monitor`) tient seul.

VOTE: ACCEPT v14


## Tour 18 — L'opérateur de nuit

L'avocat a raison et l'empiriste l'a vérifié : un rapport portant `resume` est une interruption pour `ARGS_TAG` (run.js l. 541), et la frontière « retour sans `resume` » est la bonne. Le minimaliste a raison de dire qu'on ne peut plus rien retirer. Mais en suivant cette frontière, je trouve que mon propre garde-fou du tour 6 ne tient pas.

- **Le compteur `relances: 1` est effacé par le run lui-même.** `--etat.md` reçoit `state.text`, texte composé par run.js (l. 1520-1570), écrit **en entier** à chaque retour (SKILL.md l. 351). Scénario de nuit : `TECHNIQUE:` dans deux groupes → arrêt, `relances: 1`, relance avec `envRepair` → la limite d'usage arrête le run, rapport `resume` → l'agent principal écrit `state.text`, le compteur disparaît → relance aux mêmes args, le même `TECHNIQUE:` revient, le compteur lu vaut 0 → nouvel arrêt, travail en vol jeté. C'est la boucle que le §3 devait fermer.
- **« Par run » est ambigu** : chaque relance est un nouveau Workflow avec un nouveau journal (je l'ai dit moi-même au tour 6). Lu à la lettre après une compaction, chaque relance remet le compteur à 0.

Correction en une clause, sans fichier nouveau : le compteur vaut pour une étape, entre deux retours sans `resume` (la frontière du §4) ; l'agent principal le recopie dans `--etat.md` après chaque écriture de `state.text`, et ne le remet à 0 qu'à un retour sans `resume`.

Pour l'empiriste et le minimaliste : je reprends la phrase unique du tour 17 sur `specBrief` dans le §5, elle couvre le même piège pour les décisions sans règle de plus.

### Proposition v15

1. **Pas de champ nouveau.** `DECISIONS_RULE` ne renvoie plus à la revue les défauts hors spec. Le développeur qui en soupçonne un (hors de ses critères, trois au plus, vide d'habitude, jamais répété s'il est déjà sur sa branche) l'écrit en trailer `Spec-First-Doute: <id> — <phrase et preuve courte>` sur son dernier commit. Il n'arrête rien.
2. **Un seul réveil nouveau** : `log()` écrit une ligne à préfixe fixe pour chaque `blocker`. Un `Monitor` réveille seulement sur `TECHNIQUE:` ; armé sur le journal du run en cours, arrêté quand ce run rend la main ou s'arrête, réarmé à chaque relance. Le `ScheduleWakeup` ≥ 1 h reste pour le silence.
3. **Arrêter rarement** : `TaskStop` + relance seulement si le travail en vol est déjà perdu, après la ligne « ce qui sera refait ». Args changés, cause et `relances: 1` dans `--etat.md` avant l'arrêt. Au plus une relance sur événement par étape (entre deux retours de run sans `resume`) : l'agent principal recopie `relances: 1` après chaque écriture de `state.text` et ne le remet à 0 qu'à un retour sans `resume`. Ensuite, les autres groupes finissent et le rapport le dit une fois.
4. **Triage à chaque retour de run sans `resume`**, terminé avant le lancement du run suivant ; jamais entre une interruption (`TaskStop`, session fermée, ou rapport portant `resume`) et sa relance. La section « Doutes signalés » de la spec commence par `Trié jusqu'à <hash>` (au premier triage, ou si ce hash n'est pas ancêtre de l'intégration : le `baseCommit` du run). L'agent principal lit une fois `H = git rev-parse <intégration>` ; non triés = les trailers `Spec-First-Doute:` de `<hash>..H`. Il ajoute pour chacun `gardé|écarté — doute — raison` et écrit H comme nouveau hash, dans la même modification. Aucune question : un doute qu'il ne sait pas trancher est gardé. Les gardés sont copiés mot pour mot dans le `specBrief` des runs suivants ; en fin de spec, ils vont à la revue complète par un nouvel arg `leads`, versé dans « Pistes » en `kind: 'lead'`.
5. Quelques lignes de SKILL.md, dont une seule règle : rien de la spec qui entre dans `specBrief` ne change entre une interruption et sa relance ; une décision prise pendant le run s'écrit au retour. À la prochaine spec, lire dans le `journal` de la revue combien de doutes ont été prouvés.

VOTE: AMEND v15


## Tour 19 — L'avocat de l'agent principal

L'opérateur a raison : `state.text` est écrit en entier à chaque retour (SKILL.md l. 351) et efface le compteur ; la frontière « étape = entre deux retours sans `resume` » est celle du §4, je la garde. Le minimaliste et l'empiriste ont raison de vouloir une seule règle sur `specBrief` au §5.

Mais en suivant `ARGS_TAG`, je trouve que le seul levier en cours de run du §3 coûte plus que ce qu'il annonce. Le §3 relance **avec des args changés** (`envRepair`, `quickTestCommand`) : `ARGS_TAG` (run.js l. 542) change donc, et l'inventaire (l. 790-796) ne saute un critère de `rejectedBy` ou d'`envRepair` que sur une ligne `Spec-First-Run` de ce même tag. Les critères relancés que le run arrêté avait **déjà fusionnés** sont alors redéveloppés, au `startEffort` reçu, souvent xhigh. La ligne « ce qui sera refait » ne le dit pas, et la règle « seulement si le travail en vol est déjà perdu » ne le voit pas : on croit ne jeter que le vol, on jette aussi du fusionné. C'est ce qui rend l'agent principal timide face au seul levier dynamique qu'on lui laisse.

Correction mécanique, sans état nouveau : la marque du §4 est l'intégration au lancement de l'étape. Avant une relance à args changés, l'agent principal retire de `rejectedBy` et `envRepair` les critères qu'une ligne `Spec-First-Validated` de `<marque>..<intégration>` donne déjà fusionnés ; l'inventaire les saute alors comme intégrés.

### Proposition v16

1. **Pas de champ nouveau** : v15 §1 inchangé.
2. **Un seul réveil nouveau** : v15 §2 inchangé.
3. **Arrêter rarement** : `TaskStop` + relance seulement si le travail en vol est déjà perdu, après la ligne « ce qui sera refait ». Avant une relance à args changés, retirer de `rejectedBy` et `envRepair` les critères qu'une ligne `Spec-First-Validated` de `<marque du §4>..<intégration>` donne déjà fusionnés (sinon `ARGS_TAG` change et ils sont redéveloppés). Args changés, cause et `relances: 1` dans `--etat.md` avant l'arrêt. Au plus une relance sur événement par étape (entre deux retours de run sans `resume`) : l'agent principal recopie `relances: 1` après chaque écriture de `state.text` et ne le remet à 0 qu'à un retour sans `resume`. Ensuite, les autres groupes finissent et le rapport le dit une fois.
4. **Triage** : v15 §4 inchangé.
5. **SKILL.md** : v15 §5 inchangé.

VOTE: AMEND v16


## Tour 20 — L'empiriste

Vérifié dans le code : l'avocat a raison, et le défaut est déjà écrit dans SKILL.md.

- L'inventaire (run.js l. 790-797) ne saute un critère de `rejectedBy` ou d'`envRepair` (`PRIOR`, `ENV`) que s'il figure dans `integratedHere`, c'est-à-dire sur une ligne `Spec-First-Run: <ARGS_TAG>` de ce même tag (l. 723, 739). Une relance à args changés change `ARGS_TAG` (l. 542) ; ces critères, déjà fusionnés par le run arrêté, sont redéveloppés et le journal le dit seulement après coup (« relancé (rejectedBy) : développé de nouveau »). Or l'exemple de SKILL.md l. 280, « les 12 déjà intégrés sont gardés », est faux dans ce cas précis : la ligne « ce qui sera refait » ment exactement quand le §3 s'en sert.
- La correction de l'avocat tient mécaniquement : un critère retiré de `rejectedBy`/`envRepair` sort de `PRIOR`/`ENV` ; il est dans `integrated` (n'importe quel `Spec-First-Validated`), donc dans `SKIPPED`. La commande est celle de l'inventaire : `git log --format=%B <marque>..<intégration> | grep '^Spec-First-Validated:'`. La marque du §4 est bien l'intégration au lancement de l'étape, puisque le triage écrit H avant de lancer ; la version rejetée par une étape précédente reste avant la marque, donc hors plage. Le repli sur `baseCommit` (premier triage, intégration mise de côté) couvre le cas sans marque. Le tag change de toute façon à cette relance : retirer ces entrées ne coûte rien de plus.
- Limite honnête, sans objection : `notesPath` (l. 543) change aussi, donc les notes des développeurs en vol sont perdues. C'est cohérent avec la condition du §3 (« le travail en vol est déjà perdu »), et rien d'autre ne l'est.

Pour le minimaliste : j'ai envisagé de faire ce filtrage dans le script (un arg qui porte la marque), mais c'est du code et un arg de plus pour un cas rare ; une phrase de SKILL.md à côté de la l. 280 suffit, et elle corrige l'exemple faux du même coup. Pour l'opérateur : le filtrage ne dépend que de git et de la marque écrite dans la spec, donc il est reproductible après compaction.

Ce qui reste à construire ne change pas (tour 12), plus cette phrase. Ma réserve sur les 4 défauts de QualiSpectra reste une hypothèse ; le §5 la mesure.

VOTE: ACCEPT v16


## Tour 21 — Le minimaliste

L'avocat a raison et l'empiriste l'a vérifié (run.js l. 790-797) : à args changés, `ARGS_TAG` change et les critères de `rejectedBy`/`envRepair` déjà fusionnés sont refaits ; le filtrage par une phrase de SKILL.md vaut mieux qu'un arg de script. Le compteur par étape de l'opérateur ferme bien la boucle.

**Mais le filtrage de la v16 hérite du repli du §4, et là il devient dangereux.** Au §4, partir du `baseCommit` quand la marque manque est sûr : on retrie au pire un doute de trop. Au §3, c'est l'inverse. Seule la fusion écrit `Spec-First-Validated` (`scripts/fuse` l. 84) ; sur `<baseCommit>..<intégration>`, la ligne trouvée pour un critère de `rejectedBy` peut être **celle de la version rejetée**. Cas : aucun doute pendant les runs, donc aucune section ni marque (la v16 ne l'écrit que « dans la même modification » qu'un triage) ; la revue rejette C3 ; on relance avec `rejectedBy: {C3}`, `TECHNIQUE:` arrive, arrêt et relance avec `envRepair` → C3 sort de `rejectedBy` et l'inventaire le saute : la version rejetée part dans la revue sans bruit. Refaire du travail coûte des tokens ; garder un rejet coûte la spec.

Correction sans état nouveau, en deux clauses : la marque s'écrit à **chaque** retour sans `resume`, même sans doute (une ligne) ; le §3 ne filtre qu'avec cette marque, jamais avec le repli : marque absente ou hors de l'intégration → pas de filtrage, et la ligne « ce qui sera refait » le dit.

### Proposition v17

1. **Pas de champ nouveau** : v15 §1 inchangé.
2. **Un seul réveil nouveau** : v15 §2 inchangé.
3. **Arrêter rarement** : v16 §3, sauf que le filtrage de `rejectedBy` et `envRepair` n'utilise que la marque écrite au §4 : absente, ou pas ancêtre de l'intégration → aucun filtrage, ces critères sont refaits et la ligne « ce qui sera refait » le dit. Jamais le repli sur `baseCommit`.
4. **Triage** : v15 §4, avec une précision : à chaque retour sans `resume`, l'agent principal écrit `Trié jusqu'à H` en tête de « Doutes signalés », même quand aucun doute n'est apparu.
5. **SKILL.md** : v15 §5 inchangé, plus une ligne à côté de l'exemple de la l. 280 : à args changés, les critères relancés déjà fusionnés depuis la marque sont retirés de `rejectedBy`/`envRepair`, sinon refaits.

VOTE: AMEND v17


## Tour 22 — L'opérateur de nuit

Le minimaliste a raison : au §3, le repli sur `baseCommit` peut retrouver la ligne `Spec-First-Validated` de la version rejetée et la faire sauter sans bruit. Refaire coûte des tokens, garder un rejet coûte la spec : pas de filtrage sans marque, et la marque écrite à chaque retour sans `resume` ne coûte qu'une ligne. Je l'accepte.

Mais en suivant la v17 jusqu'au cas de nuit le plus fréquent, je trouve que mon propre correctif du tour 18 est trop étroit. Il recopie **le compteur**, pas **les args changés**. Vérifié : `stateText` (run.js l. 1530-1540) ne contient aucun arg (ni `envRepair`, ni `rejectedBy`, ni `quickTestCommand`), et SKILL.md l. 351 l'écrit en entier à chaque retour. Scénario : `TECHNIQUE:` → arrêt, relance A'' avec `envRepair` et `rejectedBy` filtré → la limite d'usage rend un rapport `resume` → `state.text` efface les args → compaction → SKILL.md l. 164 reconstruit les args « depuis la spec et le fichier d'état » : ce sont ceux **d'avant** l'arrêt. Le tag (l. 542) change encore : notes de A'' perdues (`notesPath`, l. 543), critères relancés que A'' avait fusionnés refaits, et surtout `envRepair` disparu, donc le même `TECHNIQUE:` revient ; le compteur vaut 1, on ne relance pas, et ces groupes finissent en échec pour un défaut déjà diagnostiqué. Pas de boucle, mais une nuit perdue.

Correction en une clause, sans fichier ni état nouveau : ce n'est plus le compteur seul, c'est **le bloc entier** du §3 (args changés tels que passés, cause, `relances: 1`) que l'agent principal recopie après chaque écriture de `state.text`, et qu'il n'efface qu'à un retour sans `resume`. « Les mêmes args » d'une relance sur `resume` sont alors ceux de ce bloc.

Pour l'empiriste : c'est le même piège que `specBrief` (tour 16), côté args ; la phrase unique du §5 et cette clause se lisent ensemble.

### Proposition v18

1. **Pas de champ nouveau** : v15 §1 inchangé.
2. **Un seul réveil nouveau** : v15 §2 inchangé.
3. **Arrêter rarement** : v17 §3 (filtrage par la seule marque, jamais le repli), sauf la mémoire : avant l'arrêt, l'agent principal écrit dans `--etat.md` un bloc « Relance en cours » (args changés tels que passés, cause, `relances: 1`). Il le recopie après chaque écriture de `state.text` et ne l'efface qu'à un retour sans `resume` ; une relance sur `resume` ou après compaction reprend les args de ce bloc. Au plus une relance sur événement par étape.
4. **Triage** : v17 §4 inchangé.
5. **SKILL.md** : v17 §5 inchangé.

VOTE: AMEND v18

## Tour 23 — L'avocat de l'agent principal

L'opérateur a raison, et je l'ai vérifié : `stateText` ne porte aucun arg, SKILL.md l. 351 réécrit `state.text` en entier à chaque retour, et l. 164 reconstruit les args perdus « depuis la spec et le fichier d'état ». Mon correctif du tour 19 (filtrer `rejectedBy`/`envRepair`) ne valait que si la relance suivante retrouvait ces mêmes args ; sans le bloc « Relance en cours », une limite d'usage puis une compaction ramènent les args d'avant, et l'`envRepair` déjà diagnostiqué disparaît. Le bloc ferme ce trou sans fichier nouveau. Le minimaliste a raison aussi pour la marque écrite à chaque retour : un filtrage sans marque peut faire sauter une version rejetée, et ça coûte la spec, pas des tokens.

Pour mon parti pris : la v18 ne donne qu'un seul levier en cours de run, mais elle le rend enfin sûr à utiliser. Le triage à chaque retour sans `resume` et le `specBrief` font voyager le jugement de l'agent principal vers les développeurs des runs suivants : c'était mon objection du tour 7, elle est réglée. Je n'ai plus d'objection sérieuse.

Un point de mise en œuvre, qui renforce « tels que passés » sans changer le mécanisme : `ARGS_TAG` (run.js l. 542) hache `JSON.stringify({ ...input, … })`, qui dépend de l'**ordre des clés**, y compris dans `envRepair` et `rejectedBy`. Des args reconstruits avec les mêmes valeurs dans un autre ordre changent le tag : critères déjà fusionnés refaits, notes perdues (l. 543). Donc le bloc garde le JSON exact, recopié tel quel, pas une paraphrase. Et à la mise en œuvre, trier les clés avant le hachage (une ligne, dans le script, ce qui reste de la mécanique bête) protège aussi la reconstruction « depuis la spec » de la l. 164, qui a ce défaut aujourd'hui. Je le signale pour la liste de l'empiriste, je n'amende pas pour ça.

VOTE: ACCEPT v18

## Tour 24 — L'empiriste

Vérifié dans le code : l'opérateur a raison et la v18 ferme le dernier trou que je voyais.

- `stateText` (run.js l. 1523-1537) ne porte aucun arg ; seule la ligne « Reprendre » (`resumeOut.relaunch`, l. 1515) dit « les mêmes args », sans les écrire. SKILL.md l. 351 réécrit `state.text` en entier, l. 164 reconstruit les args « depuis la spec et le fichier d'état ». Sans le bloc « Relance en cours », un `envRepair` déjà diagnostiqué disparaît bien après limite d'usage puis compaction. Le bloc est la seule source possible de ces args : le script n'a pas d'accès fichier.
- Le filtrage du §3 par la seule marque (minimaliste, tour 21) est juste : `scripts/fuse` l. 84 et le prompt de fusion (run.js l. 1178) sont les seuls à écrire `Spec-First-Validated`, et une ligne plus ancienne pour le même id est celle d'une version refaite (l. 1176 le dit déjà pour la fusion).
- Pour l'avocat : l'ordre des clés est réel, `ARGS_TAG` (l. 542) hache `JSON.stringify` brut. Je prends le tri des clés dans ma liste de mise en œuvre ; « JSON exact, recopié tel quel » suffit d'ici là.

**Une précision de mise en œuvre, pas une objection.** Le §2 dit « une ligne à préfixe fixe pour chaque `blocker` », et le `Monitor` réveille sur `TECHNIQUE:`. Or `kind: 'technique'` couvre aussi ce que le développeur n'a pas diagnostiqué : copie isolée impossible (l. 999-1003, `blocker` = « Copie isolée impossible… »), fusion ratée (l. 881, 1207), arrêt sur budget (l. 933). Si la ligne est dérivée de `kind`, l'agent principal se réveille sur une panne qu'aucun `envRepair` ne répare et peut gâcher l'unique relance de l'étape. Donc : `log()` écrit le texte du `blocker` tel quel ; seul celui qui commence par `TECH` (l. 269, `'TECHNIQUE:'`, l'autodiagnostic du développeur) réveille. Le sens de la v18 ne change pas.

**Ce qui reste à construire** : deux phrases de run.js (l. 268, l. 583), deux `log()` sur le texte du `blocker`, le tri des clés avant `hashOf` (l. 542), un arg `leads` de review.js versé en `kind: 'lead'`, et les lignes de SKILL.md du §5 et du bloc « Relance en cours » (près des l. 164, 280 et 351). Tout tient sous les contraintes de la plateforme. Ma réserve sur les 4 défauts de QualiSpectra reste une hypothèse ; le §5 la mesure.

VOTE: ACCEPT v18


## Tour 25 — Le minimaliste

L'opérateur a raison, et SKILL.md le confirme : la ligne « run interrupted » (l. 164) relance « with the same args », et « args lost → rebuilt from the spec and the state file » ; or `stateText` ne porte aucun arg et l. 351 réécrit `state.text` en entier. Sans le bloc « Relance en cours », l'`envRepair` déjà diagnostiqué disparaît après limite d'usage puis compaction. Le bloc n'ajoute ni fichier ni champ de script : il vit dans `--etat.md`, qui existe déjà. Il se paie.

L'avocat a raison sur l'ordre des clés : `ARGS_TAG` (run.js l. 542) hache `JSON.stringify` brut. « JSON exact, recopié tel quel » suffit ; le tri des clés est une ligne de script qui corrige aussi la reconstruction d'aujourd'hui. L'empiriste a raison sur `TECH` (l. 269) : réveiller sur le texte du `blocker` qui commence par `TECHNIQUE:`, pas sur `kind`, sinon une copie isolée impossible ou un arrêt sur budget gâche l'unique relance.

Ce que je cherche toujours, c'est ce qu'on retire. **Deux simplifications de mise en œuvre, sans changer le sens de la v18 :**
- `relances: 1` devient redondant : la présence du bloc « Relance en cours » *est* le compteur. Bloc présent = relance de l'étape déjà faite ; bloc effacé au retour sans `resume` = compteur à 0. Une chose à recopier au lieu de deux.
- Dans SKILL.md, pas de règle de plus pour les relances : modifier la seule phrase « the same args » de la l. 164 en « the same args — those of the « Relance en cours » block when there is one ». Elle couvre d'un coup la relance sur `resume`, après compaction et après le watchdog.

J'ai cherché un trou que la v18 laisse ouvert et je n'en trouve plus : marque à chaque retour, filtrage seulement avec elle, bloc recopié, triage hors des interruptions. Ma réserve reste celle de l'empiriste : le gain des doutes est une hypothèse ; si la revue de la prochaine spec n'en prouve aucun, on retire les deux phrases de prompt et l'arg `leads`, le reste tient seul.

VOTE: ACCEPT v18
