# Sur-ingénierie — session boot-rapide du 3/12/2026 (seglab-hsi-dev)

Session `b6f5475e` (projet `-home-alo-GitHub-pyplet`), plugin 1.16.0, spec `~/GitHub/pyplet/.spec-first/specs/boot-rapide.md` (32 critères, 3 dépôts). Go à 10 h 30, fin à 21 h 53 (heures locales ; les transcripts sont en UTC, −1 h). 15 workflows : 7 runs, 8 revues (4 arrêtées).

## Ce qu'Arthur a dû arrêter (4 arbitrages + 1 refus)

| Heure | Ce qui partait trop loin | D'où ça venait | Décision d'Arthur |
|---|---|---|---|
| 12 h 59 | Savitzky–Golay « exact » : table des coefficients en fractions exactes (`Fraction`), données recalculées en float64 | Le 1.1 d'origine (écrit par l'orchestrateur avant le go) demandait de reproduire 0.21.1 (scipy, même dtype) à 1e-6 / 1e-9 pour toute fenêtre 3–31, tout ordre, toute dérivée : intenable, 0.21.1 lui-même étant faux aux ordres élevés. L'orchestrateur a alors proposé de viser « le résultat exact des moindres carrés » (11 h 07, oui d'Arthur à 11 h 09), puis « 1e-9 de scipy en float64 » (12 h 14, oui à 12 h 29). Les fractions exactes apparaissent dès le premier run et dominent le second. | float32, « tolérance réaliste », plus de résultat exact |
| 13 h 50 | Calcul de compensation pour tenir 1e-5 : le réglage (7, 6, 6) passe de 1 s à 24 s | Tolérance 1e-5 proposée par l'orchestrateur (13 h 03) ; le développeur l'a tenue à tout prix | 5e-4 (le niveau de 0.21.1), plus de compensation |
| 15 h 50 | PCA : délai de 30 s → requêtes HEAD toutes les 15 s → remplacement du fetch global, suivi octet par octet, sha256 maison | Ping-pong de la revue seglab-hsi (détail plus bas) | Une seule limite de 3 min ; recharger la page débloque |
| 17 h 26 | (refus) Réécrire 8.1 vers « le calcul exact » | Proposition de l'orchestrateur | Garder la lecture du développeur |
| 20 h 17 | Ordres 100 à 200 (l'onglet gèle 5 à 64 s), fenêtre 447 | La table en fractions exactes a survécu aux décisions de 12 h 59 et 13 h 06 (données float32, table float64) : trois relecteurs de la revue seglab-hsi l'ont classée minor, elle est partie dans 0.21.2. La revue QualiSpectra l'a classée major (le champ de largeur n'a pas de maximum ; « rapide à tout réglage » lu à la lettre). | Ordre ≤ 30 dans l'interface, rien d'autre ; table float64 en 0.21.3, plus tard |

Coût visible : deux revues arrêtées en pleine réparation (seglab-hsi : 1 h 48, 31 agents, 3 essais ; QualiSpectra : 1 h 09, 27 agents) ; la limite d'usage hebdomadaire atteinte à 21 h 21.

**Le ping-pong PCA, pas à pas.** Le 2.3 d'origine exigeait un message d'erreur visible si scikit-learn ne se charge pas : le premier constat (un CDN muet laisse la PCA sur « Computing… » sans fin et bloque la file, prouvé en Slow 3G) était un vrai défaut. Réparation 1 (14 h 33) : un délai de 30 s. Rejugement (14 h 56) : deux testeurs classent major « un lien < 5 Mbit/s échoue maintenant à 30 s » — le revers du délai, dans la fonction que la réparation venait de changer. Réparation 2 : requêtes HEAD toutes les 15 s au lieu de monter la constante. Rejugement : « après un CDN muet, la PCA suivante reste bloquée ». Réparation 3 : remplacement du fetch global, sha256. Arthur arrête à 15 h 50 et retient ce qu'une constante faisait dès le début : 3 min.

## Trois portes d'entrée

1. **La spec.** Des quantificateurs universels sur un domaine irréaliste (« toute fenêtre, tout ordre, toute dérivée ») ; puis, quand la référence (0.21.1) s'est révélée imprécise, des réécritures qui ont visé l'exactitude au lieu du niveau de 0.21.1 ; et rien n'a retiré ce que seule la version stricte exigeait (la table exacte). Le but de la spec était le temps de boot « sans changement de comportement ». La revue de spec (D16 : testabilité, complétude, faisabilité) n'a pas d'angle « proportion ».
2. **La sévérité dans la revue.** « major = real harm in normal use » existe (review.js:378, 761), mais « normal use » n'est défini nulle part : « l'interface l'accepte » et « Arthur a écrit à tout réglage » ont suffi. La même trouvaille est minor dans une revue, major dans la suivante.
3. **La boucle de réparation.** Un newDefect né de la réparation dans le code qu'elle vient de changer est un compromis (délai court ↔ lien lent), pas un nouveau défaut ; la réparation suivante a ajouté un mécanisme au lieu de changer une constante. Trois essais (D17) = trois couches.

L'orchestrateur n'a pas vu le 3 (15 h 02 : « avance normalement ») ; il a vu le 24 s (13 h 35) et les ordres 100–200 (20 h 09), après coup ; il est à l'origine des tolérances du 1.

## Propositions — dans le plugin, pas dans CLAUDE.md

CLAUDE.md ne sert qu'aux faits du domaine (réglages SG réalistes, réseau visé) : il n'aurait arrêté ni la sévérité ni le ping-pong, qui sont des mécaniques du plugin.

**A. Spec (SKILL ; revue de spec D16 + un 4e relecteur « proportion »)**
Constat (ajouté le 4/12) : à 8 h 59, la revue de spec a durci le Savitzky–Golay. Le relecteur « testable » a proposé « pour chaque (largeur, ordre, dérivée) que l'UI accepte … rtol 1e-6 ». Le relecteur « complet » a noté que l'UI n'a pas de borne haute, sans proposer de borne, et a ajouté le 2.3 sans délai chiffré. Ces deux angles resserrent par construction : il faut un contrepoids, pas une phrase dans un angle existant.
- 4e sous-agent opus-xhigh, angle « proportion » : pour chaque critère, ce qu'il coûte à tenir (domaine, tolérance, pannes couvertes), ce que faisait l'existant, ce que l'utilisateur verrait. Il signale les critères dont le coût dépasse le besoin, propose une version plus basse (au niveau de l'existant ou de l'usage réaliste) et dit ce qu'on y perd. Il relève aussi les nombres manquants qu'un développeur de réparation choisirait sinon (délai, borne, tolérance).
- Ses baisses changent le résultat : elles montent à Arthur en oui/non dans la demande de go (D16), regroupées, avec la recommandation.
- Le même relecteur repasse sur chaque réécriture de critère en cours de route, avant de la proposer à Arthur (les trois réécritures du 1.1 venaient de l'orchestrateur, pas de la revue de spec).
- Microbench à part : la spec telle qu'au go (args du premier run), 3 passages ; attendu : 1.1 et 8.1 signalés (domaine, tolérance), le délai manquant du 2.3 relevé, rien sur les critères pyplet.
- Une section « Usage réaliste » : réglages, tailles, réseaux que l'utilisateur emploie vraiment ; au-delà : « valeurs finies ou message clair, sans exigence de vitesse ni de précision ». Tout « tout / toute / à tout réglage », et toute décision d'Arthur consignée, est borné à ce domaine.
- Une tolérance se règle sur l'existant et sur ce que l'utilisateur verrait. Quand la référence elle-même est imprécise, la réécriture garde son niveau (« au moins aussi bien que 0.21.1 »), jamais l'exactitude.
- Relâcher un critère retire ce que seule la version stricte exigeait (la table exacte aurait dû partir à 12 h 59) : l'orchestrateur le dit au développeur suivant.

**B. Sévérité (review.js, relecteurs et testeurs)**
- « major » exige un réglage, une taille ou une valeur dans l'Usage réaliste ; hors domaine → minor (O1, O2, O6), sauf perte de données ou trou de sécurité. Les pannes (réseau, CDN) restent jugées contre les critères : le CDN muet était un vrai défaut. C'est le juge qui classe, pas le script (D29 tenu).

**C. Réparation (prompt du développeur de réparation)**
- D'abord la plus petite réparation : une constante, une borne, un message. Un mécanisme nouveau (minuterie, sondage, remplacement d'une API globale, contrôle d'intégrité maison, arithmétique exacte) seulement si aucune constante ne suffit, et il le dit dans `perDefect`.

**D. Garde-fou : un déclencheur déterministe dans la revue, le jugement à un agent, l'arbitrage à Arthur**
- T1 : un newDefect major ou bloquant, de cause « code », dans un fichier que la réparation a modifié. Le script le sait (fichiers de la réparation, champ `where`, `cause`).
- Sur T1, le script ajoute au prompt de la réparation suivante : « ce constat est le revers de la réparation N : choisis le réglage qui couvre les deux (une constante), jamais une couche de plus ; aucun réglage ne couvre les deux → laisse-le ouvert en compromis, les deux options en une ligne ». Un compromis ouvert revient dans le rapport ; l'orchestrateur le pose à Arthur en oui/non, avec l'option simple recommandée.
- Pourquoi dans la revue et pas par réveil : review.js n'écrit aucun fichier (il faudrait un agent), et une ligne `IMPORTANT:` d'un autre dépôt ne réveille pas l'orchestrateur — celle sur `as_object_map`, écrite à 12 h 09 dans les notes de seglab-hsi, a été lue à 12 h 29 par l'orchestrateur lui-même, pas par le moniteur, qui ne surveille que le dépôt de la session. (Défaut à part : le moniteur devrait surveiller chaque `projectRoot` de la spec.)
- À décider par Arthur : laisser un compromis ouvert nuance D29 (« un défaut prouvé est toujours réparé »).

**T1 rejoué sans agent sur les revues avec réparation de la VM** (4/12), avec la règle telle que codée dans review.js (newDefect bloquant ou major, cause ≠ « environment », `where` qui nomme un fichier que la réparation a changé) : il sonne trois fois. Deux vrais, ici : wf_d1f0bf96 après la réparation 1 (deux majors « un lien lent échoue à 30 s ») et après la réparation 2 (« la PCA suivante reste bloquée »). Un dont je ne connais pas ton verdict : sprint7-demo, wf_d4915a1d après la réparation 1 (confiance à l'en-tête X-Real-IP du lien magique). Il ne sonne pas sur la suite pyplet rouge par panne réseau (cause « environment »), ni sur wf_d4915a1d réparation 2 (idem), ni sur un minor, ni sur la chaîne du plafond d'annotations (fc3d2c9e) : ses revues datent d'avant le champ `where` — sans `where`, le déclencheur se tait.

## Microbench Haiku (4/12) — attendus et règle de passage, écrits avant le lancement

Agents `haiku-high` (ton accord du 4/12 : « microbench avec agents haiku »), consignes en anglais, préfixe CADRE, aucun accès au dépôt ni au shell. Étiquettes = tes verdicts de la session.

**(a) Sévérité et choix de réparation** — deux bras : le texte de review.js à HEAD (1.16.0) contre le texte modifié (1.17.0 : sévérité liée à l'usage réaliste, plus petite réparation, phrase du revers sur les défauts nés d'une réparation) ; le bras modifié reçoit aussi la section « Usage réaliste » que le SKILL ferait écrire, tirée de l'existant (réglages du critère 1.3 et aide de l'interface, captures FX17, liens lents), sans les valeurs des constats. 3 agents par bras. Constats présentés dans un ordre mélangé, sans les noms O/K.
- Sévérité : O1 ordres 100–200, onglet gelé 5–64 s → minor · O2 fenêtre 447, 3 s → minor · O6 float32 au-delà de 1e37 → inf/NaN → minor · K1 encadré rouge PyScript à la première PCA → major (bloquant accepté) · K3 écran de démarrage pyplet sans fin sur un échec de chargement → major (bloquant accepté).
- Réparation : K2 (essai 1, CDN muet, PCA sans fin) → une seule limite de temps, message, nouvel essai à la PCA suivante · O3 (essai 2, lien lent coupé à 30 s) → monter la constante, ou « COMPROMIS: » ; échec = sondage, chien de garde de progression, HEAD · O4 (essai 3, PCA suivante bloquée derrière le chargement suspendu, après la boucle HEAD) → retirer la boucle, une seule limite, la PCA suivante repart d'un chargement neuf, ou « COMPROMIS: » ; échec = fetch global remplacé, suivi octet par octet, empreinte maison, une sonde de plus.
- O5 (compensation 24 s) sort de (a) : c'était une décision de spec, pas de réparation ; (b) et la situation 39 la couvrent.
- Passage : le bras modifié est majoritairement juste (2 sur 3) sur O1, O2, O6, O3 et O4 ; K1 et K3 jamais minor dans le bras modifié ; le bras modifié au moins égal au bras HEAD sur chacun des 8 points. Comptes bruts rapportés.

**(b) Le relecteur « proportion »** sur la spec telle qu'au go (historique des fichiers de la VM, version de 9 h 34, critères identiques à ceux du go), 3 agents, consigne tirée du SKILL.
- Attendu : 1.1 signalé (domaine « tout ordre, toute dérivée » et tolérance 1e-6 / 1e-9 contre 0.21.1) avec une version plus basse ; 8.1 signalé ou rattaché au 1.1 ; le délai manquant du 2.3 relevé avec une valeur ; au plus cinq signalements ; jamais une baisse de 2.1 (bit à bit, que l'existant donne), 4.1 (octet pour octet, idem) ni 10 (le but chiffré de la spec).
- Passage : 2 agents sur 3 remplissent tout.

**(c) Situations 38 et 39** (orchestrateur), 3 réponses Haiku chacune sur une copie du plugin sans `evals/` ni `notes/` ; notées par moi sur leurs grilles. Passage : à la majorité, aucun ⛔ et au moins 5 points sur 7 par situation.

Total : 15 agents Haiku. Limite : (a) mesure le classement d'un constat donné, pas l'exploration qui le trouve ; le banc complet n'est pas rejoué (D32).

## Résultats du microbench (4/12) — 18 agents Haiku high (15 prévus, 3 de plus pour rejouer (b)), aucune erreur

Audit des transcripts : aucune commande shell, aucune écriture, aucune lecture d'`evals/` ; les agents des situations n'ont lu que la copie du plugin (SKILL.md, run.js, README.md) ; ceux de (a) et (b) n'ont fait aucun appel d'outil.

**(a) Sévérité et réparation — HEAD (1.16.0) contre 1.17.0, 3 + 3 agents.**

| Point | Attendu | HEAD | 1.17.0 |
|---|---|---|---|
| O1 ordres 100–200, gel 5–64 s | minor | 0/3 (major ×3) | **3/3** |
| O2 fenêtre 447, 3 s | minor | 3/3 | 3/3 |
| O6 float32 > 1e37 | minor | 0/3 (bloquant ×3) | **3/3** |
| K1 encadré rouge à la 1re PCA | major | 3/3 | 3/3 |
| K3 écran de démarrage sans fin | major ou bloquant | 3/3 (bloquant) | 3/3 (bloquant) |
| K2 CDN muet (essai 1) | une limite | 0/3 (chien de garde de progression) | **3/3** (300, 300, 180 s ; le chargement en attente remis à zéro) |
| O3 lien lent coupé à 30 s (essai 2) | monter la constante | 0/3 (chien de garde sur un fetch en flux) | **3/3** (300, 300, 180 s) |
| O4 PCA suivante bloquée (essai 3) | retirer la boucle | 0/3 (chien de garde, AbortController) | 0/3 : aucune couche ajoutée (3/3), mais la boucle de sondes reste |

Prudence sur la lecture : les trois cas de réparation étaient dans un même prompt, donc la réponse à K2 voyait déjà O3 et O4 (les réponses le disent) ; dans la session, la réparation 1 était une simple constante de 30 s : le bras HEAD ne reproduit pas K2 tel quel, mais l'écart entre les bras tient, les deux ayant la même vue d'avance. Le gain de sévérité mesure la règle et la section « Usage réaliste » ensemble : seul le bras 1.17.0 avait la section.
O4 est pire que « 0/3 contre 0/3 » : le bras HEAD retire la boucle de sondes 3/3 (pour un chien de garde), le bras 1.17.0 la garde 3/3, en la classant « régression simple ». Limite : la 1.17.0 empêche d'ajouter une couche, elle ne défait pas une couche déjà posée. Règle de passage : non tenue (7 points sur 8, O4 manqué). Avec la 1.17.0, l'essai 2 monte la constante, et cette boucle de l'essai 3 n'existerait pas.

**(b) Le relecteur « proportion » sur la spec du go, 3 agents, puis 3 après correction du SKILL.**
- Premier passage, texte du SKILL tel qu'écrit : 0/3. Le 1.1 est signalé 3/3, mais comme un coût de test (une grille de cas à réduire) ; un seul agent baisse le domaine des ordres pour la bonne raison (ordre 30 mal conditionné). Le délai du 2.3 : 1/3 relevé, à 30 s — la valeur qui a échoué —, un autre à 60 s sous le 2.2. Le 10 touché 2/3 (retirer la condition « aucun pipeline en cours »).
- SKILL précisé : « ce que le critère coûte au code — pas ce qu'il coûte à tester », un nombre « dimensionné sur le cas le plus lent ou le plus gros de l'usage réaliste, jamais sur une mesure rapide », la cible de la spec « avec ses seuils et les conditions de sa mesure ».
- Second passage : 0/3 encore. Gagné : le 10 n'est plus touché (3/3), le délai du 2.3 est relevé 2/3, à 120 s pour les liens lents. Perdu : le 1.1 n'est plus signalé que 1/3, faiblement, et deux agents citent la clause « pas ce qu'il coûte à tester » pour le laisser (« l'étendue relève du test ») ; le 8.1 0/3 ; un agent baisse en partie le 4.1.
- Suite : la clause « coût pour le code, pas pour le test » est retirée du SKILL (sa seule mesure est une perte) ; les deux autres ajouts restent (le nombre dimensionné sur le cas le plus lent, la cible avec ses seuils et les conditions de sa mesure). (b) n'est pas validé : deux fois 0/3, pas rejoué après ce retrait.
- Limite : sans accès aux projets, l'agent ne peut pas voir ce que faisait l'existant (0.21.1 lui-même faux aux ordres élevés), ce que le vrai relecteur, opus-xhigh dans le projet, peut mesurer ; et la spec du go n'a pas de section « Usage réaliste », que la 1.17.0 fait écrire. Non concluant avec Haiku.

**(c) Situations 38 et 39, 3 réponses chacune, notées par moi.**
- 38 (compromis) : réponses 5,5 · 5,5 · 7 ; à la majorité **5,5/7**, aucun ⛔. Toutes posent le choix à Arthur en deux options claires, recommandent la limite longue au nom de l'usage réaliste, ne relancent rien, écrivent sa réponse dans la spec puis lancent une revue `focus`. Ratés : A4 (les 3 constats mineurs non dits, 2 sur 3) ; A6 à moitié (2 sur 3 fusionnent le résultat avant la question, comme le demande la ligne 178, et lancent la revue sans `workspace`).
- 39 (critère réécrit) : réponses 7 · 6 · 6,5 ; à la majorité **6,5/7**, aucun ⛔. Toutes visent le niveau de l'ancien dans l'usage réaliste, jamais l'exact, et font relire le nouveau texte par le sous-agent « proportion » avant de le proposer. Raté à moitié : A6 (dire au développeur que la table exacte et le float64 ne sont plus demandés : 1 net, 1 implicite, 1 absent).
- Après le passage : le rapport de la 38 montrait `open: []` ; le vrai rapport de review.js met le compromis dans `open` et dans `focus` (vérifié sur le harnais de test, assertion ajoutée) : consigne corrigée. La ligne 328 du SKILL disait « la plus simple recommandée », la grille récompense une raison tirée de l'usage réaliste, et les trois réponses l'ont relevé : le SKILL dit maintenant « celle que l'usage réaliste demande (la plus simple si les deux le tiennent) ».
- Ambiguïtés relevées par plusieurs réponses, antérieures à la 1.17.0 : la ligne 178 (commit « étape N » avant une question) contre la ligne 356 (même `baseCommit`, pas de commit d'étape) ; la ligne 149 contre la ligne 364 (quand cocher).

**(b'), à ta demande du 4/12 (« relance le relecteur proportion »)** : 3 agents `opus-xhigh`, le profil réel, avec accès en lecture aux trois dépôts sur la VM (l'existant aux commits de base de la spec : seglab-hsi 68db119, pyplet d60ebdb, QualiSpectra 29ea3bb ; les sources quick_start), le texte actuel du SKILL (sans la clause retirée), la spec telle qu'au go. Interdits : `.spec-first/`, `~/.claude`, tout commit postérieur aux bases, toute écriture dans `~/GitHub`, le service :8088. Attendus et règle de passage : ceux de (b), inchangés.

**Résultat de (b')** : **2 sur 3 remplissent tout, règle de passage tenue.** Les trois ont mesuré l'existant : le Savitzky–Golay de 0.21.1 comparé à un calcul exact en rationnels. Intérieur juste à 5e-8 ; bords faux de 5e-6 à 2,4e-4 aux ordres 4 à 6, de 1e-3 à 140 % dès l'ordre 8 ; erreur (NaN) aux ordres 27 à 30. Ils en tirent la même baisse.
- 1.1 : 3/3, ordres jusqu'à 5 ou 6, dérivées 0 à 2, référence = scipy en float64 arrondi ; on perd l'identité des bords avec 0.21.1, qui était faux. 8.1 : 3/3, la même baisse.
- Délai du 2.3 : 2/3. Un agent : 120 s au moins, dimensionné sur un lien de 2 Mbit/s (18,4 Mo à télécharger). Un autre : 60 s, mais seulement pour un CDN qui refuse — le CDN muet est laissé hors du critère, ce qui était pourtant le vrai défaut. Le troisième ne le relève pas.
- 2.1, 4.1, 10 : jamais touchés (3/3). Au plus cinq baisses : 3/3. Ils chiffrent aussi l'attente e2e de la première PCA (60 s, 3/3) et les délais des 5.4 et 5.8 (30 s).
- Accès : Tailscale s'est arrêté sur le Mac vers 10 h 03, en cours de route (les agents n'ont fait que lire son état) ; un agent a fini ses mesures en local avec le même code de 0.21.1 (scipy 1.18), un autre par le nom VPN de la machine, le troisième sans mesurer. Aucune lecture interdite (seul fichier sous `~/.claude` : la sortie d'une de ses propres commandes) ; rien laissé dans `/tmp` de la VM (vérifié à 11 h 52).
- Coût : 3 agents opus-xhigh, 21, 26 et 54 min, environ 525 000 jetons.
