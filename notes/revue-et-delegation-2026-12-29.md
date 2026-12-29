# Pistes d'amélioration : revue et délégation (29/12/2026)

**Statut : notes pour plus tard. Rien n'est à mettre en place pour l'instant.**

## But (Arthur)

Tirer parti de l'autonomie des nouveaux modèles : l'agent principal donne le minimum, sans micro-management.

## Revue

- Un mélange de `/code-review` et de `/verify` : lire le code, puis vérifier avec des preuves que tout fonctionne.
- Entrée donnée au relecteur : **les numéros de commit et les critères**. Pas de liste de choses à ignorer, pas d'analyse prémâchée.
- Sortie : des **preuves** remises à l'agent principal, qui peut ensuite trier ce qui remonte.
- L'appel devrait ressembler à un appel de skill (quasi un appel de fonction).

## Développement

- Même principe : le contexte et les critères, sans dire comment faire.

## Non décidé

- Deux agents (un pour la lecture du code, un pour la vérification) ou un seul qui couvre les deux avec des angles différents.

## Matière relevée (run des 22-23/12 et Claude Code 2.1.358)

- Code : découpage et « ne tranche pas, rapporte » utiles ; mais consignes souvent au niveau des fichiers, fonctions et conception, et critères reformulés.
- Revue : les longues pistes données aux relecteurs ont aussi servi (5 critères recalés, dont un bug bloquant sur un cas visé par les pistes). Une consigne courte doit donc être comparée, pas supposée meilleure.
- `/code-review` : cherche des bugs dans un diff, lit le `REVIEW.md` de la branche par défaut, ignore la spec. Accepte une plage `base..head`. Par défaut, certains modèles masquent les nits et les bugs préexistants.
- `/verify` : lance l'appli et observe ; interdit d'utiliser tests et typecheck comme preuve ; au moins un essai pour casser ; verdict PASS / FAIL / BLOCKED / SKIP. Part du diff, pas des critères ; peut écrire `.claude/skills/verify/SKILL.md` dans le dépôt.

## Pour trancher un ou deux agents

Rejouer les deux montages sur des défauts déjà connus (`.spec-first/escaped.md`) et comparer : défauts trouvés, faux positifs, coût.
