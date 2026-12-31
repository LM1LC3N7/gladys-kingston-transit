# Kingston Ontario Transit

Les **prochains passages des bus de Kingston** en temps réel et l’**état des
lignes Express** près de chez vous à Kingston (Ontario), dans Gladys.

Intégration non officielle : elle n’est ni affiliée à la Ville de Kingston ni
à Kingston Transit, ni approuvée par elles. Elle n’utilise aucun logo : la
licence de données ouvertes de la Ville de Kingston (City of Kingston Open
Data Licence) n’accorde aucun droit sur les noms, armoiries, logos ou autres
symboles officiels de la Ville.

Elle a été testée sur les flux réels de la Ville de Kingston, jamais dans une
vraie maison : dites-nous sur le forum Gladys comment elle se comporte chez
vous.

## Démarrer en 3 étapes

Aucune connaissance technique ni aucun compte : il n’y a **rien à créer,
aucune clé**.

1. **Vérifiez l’adresse de votre maison dans Gladys** : _Paramètres →
   Maisons_. La maison doit avoir une position sur la carte. L’intégration
   s’en sert pour trouver les arrêts proches. La position reste dans votre
   Gladys.
2. **Installez l’intégration** depuis le catalogue, et acceptez l’accès à la
   position de la maison. Ouvrez sa page de configuration et cliquez sur
   **Enregistrer**, sans rien remplir.
3. Ouvrez l’onglet **Découverte** de l’intégration. Les 3 arrêts les plus
   proches de chez vous y sont proposés, avec leur nom et la direction de
   leurs lignes, ex. « Kingston – Union / Beverley (1 → Montreal Street,
   2 → Division Street, N1 → Bus Terminal) », ainsi que
   l’appareil **Kingston – Express**. Cliquez sur **Ajouter** sur ceux que
   vous voulez.

C’est tout. Vous avez maintenant les **prochains passages** à chaque arrêt et
l’état des lignes Express.

Le message en haut de la page de configuration vous dit quoi faire ensuite.
Par exemple : « Prêt : 3 arrêts et les lignes à ajouter. Ouvrez l’onglet
Découverte… ».

Les noms des appareils commencent par **Kingston –** : faciles à retrouver
dans la liste des appareils de Gladys. Kingston donne souvent le même nom aux
deux côtés d’une rue : le nom de l’appareil finit alors par le numéro de
l’arrêt (« Kingston – Division / York · 00283 »). Vous pouvez les renommer
librement dans Gladys.

### Afficher les passages sur le tableau de bord

1. Ouvrez le tableau de bord, puis cliquez sur **Modifier**.
2. Ajoutez un widget et choisissez **Passages Kingston**.
3. Choisissez l’arrêt, puis enregistrez.

Le widget **État des lignes Express** s’ajoute de la même façon.

Les passages suivis en temps réel sont en vert. Les horaires prévus portent
un **~** et sont en gris : « ~12 min » veut dire « prévu dans 12 minutes ».

## D’où viennent les passages

- **Bus** : les prévisions en temps réel de la Ville de Kingston
  (GTFS-Realtime, ouvert, sans clé, en HTTPS), lues une fois par minute pour
  tous vos arrêts à la fois. La Ville les reconstruit toutes les quelques
  secondes ; l’intégration ne les lit jamais plus d’une fois toutes les 30
  secondes.
- **Directions et descriptions des arrêts** : Transitous, un service
  communautaire gratuit, interrogé environ une fois par jour et par arrêt (un
  redémarrage de l’intégration l’interroge de nouveau).
- **État des lignes Express** : les alertes de service de la Ville de
  Kingston, lues toutes les 2 minutes.

Quand un serveur répond par une erreur, est surchargé (HTTP 429, 5xx) ou ne
répond pas, l’intégration le laisse tranquille une minute, puis 2, 4… jusqu’à 6
heures, ou plus longtemps s’il le demande (`Retry-After`, plafonné à 6 heures).
Cette pause survit à un redémarrage de l’intégration. Une lecture ratée ne
change rien aux appareils ; un flux dont l’en-tête a plus de 10 minutes (figé à
la Ville) compte comme une lecture ratée. Après environ 3 minutes d’échecs (au
moins 3 lectures ratées d’affilée), ils affichent 999 et une ligne vide
(arrêts), `Inconnu` (lignes Express) et « Pas de données pour l’instant » dans
le résumé, et la ligne d’état de l’intégration dit quand aura lieu le prochain
essai, jusqu’à la prochaine bonne lecture. Les widgets et les actions de scène
le disent aussi.

## Surveiller d’autres arrêts (travail, école…)

Pour un arrêt loin de chez vous :

1. En bas de la page de configuration, cliquez sur **Chercher un arrêt**.
   Tapez une rue, un lieu ou le numéro de l’arrêt, ex. « Cataraqui » ou
   « Division York ».
2. La réponse liste les arrêts avec leur numéro et la direction de leurs
   lignes, ex. `00345 — Brock / Regent (…)`.
3. Copiez le numéro (`00345`) dans **Arrêts**, enregistrez, puis ajoutez
   l’arrêt dans l’onglet **Découverte**.

Le numéro a cinq caractères, comme dans les avis de la Ville (« Stop 00283
Division / York »). Les zéros du début peuvent être omis : `283` est
`00283`. Sauf pour trois anciens arrêts numérotés `445`, `518` et `779`,
distincts de `00445`, `00518` et `00779` : pour ces trois-là, tapez le numéro
complet, zéros compris. Certains numéros commencent par un **S** (`S02077`) :
il fait partie du numéro, `S09046` et `09046` sont deux arrêts différents.
Chaque quai d’un terminus a son propre numéro (Cataraqui Centre : `S02077`,
`S02078`, `S02079`…).

### Pour aller plus loin

Le champ **Arrêts** accepte plusieurs numéros séparés par des virgules, un
filtre de lignes après `@` et un nom après `:`.

| Saisie                   | Signification                                 |
| ------------------------ | --------------------------------------------- |
| `00345`                  | toutes les lignes qui passent à l’arrêt 00345 |
| `00345@2`                | la ligne 2 seulement                          |
| `00345@2\|12`            | les lignes 2 et 12                            |
| `00345@2:Bus du travail` | la ligne 2, affichée « Bus du travail »       |
| `S02077@501`             | la 501 Express, à un quai de Cataraqui Centre |
| `436`                    | Union / Beverley (00436)                      |

Les lignes se désignent par leur numéro, comme sur les panneaux : `2`, `12`,
`19A`, `501`, `N1`.

## Ce que contient chaque appareil

**Arrêt :**

- **Prochain passage**, **Passage 2**… : les minutes d’attente. 999 veut dire
  qu’aucun passage n’arrive, ou qu’il n’y a pas de données pour l’instant.
- **Ligne du prochain passage**… : la ligne (« 2 », « 501 »).
- **Prochains passages** : un résumé, ex. `2 3 min · 501 11 min`.

**Express :** pour chaque ligne Express (501, 502, 601, 602, 701, 702, 801,
802 : un numéro par sens, comme la Ville les publie), un **état** (`Normal`,
`Perturbé`, `Avis` ou `Inconnu`) et le **message** de l’alerte. Une alerte sur
toute la ligne sans service, avec un service réduit ou de gros retards est une
perturbation ; toute autre annonce est un avis. Une alerte sur un arrêt de la
ligne (arrêt fermé ou non desservi) s’affiche en **avis** de la ligne, jamais en
perturbation ; quand la Ville ne donne aucun texte à une telle fermeture, le
message liste les numéros des arrêts (« Arrêts non desservis : 00283, S00399 »).
`Inconnu` : le flux d’alertes n’a pas pu être lu depuis un moment, ou a plus de
10 minutes depuis environ 3 minutes et au moins 3 lectures (le message dit alors
que le flux est figé).

## Scènes

**Déclencheurs :**

- **Passage imminent** : un passage descend sous 1, 2, 3, 5, 10 ou 15
  minutes. Exemple : « quand le 12 est à 5 minutes, allumer la lumière de
  l’entrée ».
- **État d’une ligne modifié** : une ligne Express est perturbée, revient à
  la normale ou reçoit un avis. Exemple : « si la 501 reçoit un avis,
  m’envoyer un message ».

**Actions :**

- **Lire les prochains passages** : ex. un message chaque matin « Votre 12
  passe dans {{minutes}} minutes ».
- **Lire l’état d’une ligne** : renvoie l’état, le message Kingston et
  `normal` (vrai ou faux).

## Dépannage

| Message ou symptôme                                                   | Que faire                                                                                                   |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| « renseignez l’adresse de votre maison »                              | _Paramètres → Maisons_ : placez la maison sur la carte, puis enregistrez de nouveau la configuration.       |
| « Gladys n’a pas partagé la position de votre maison »                | Réinstallez l’intégration en acceptant l’accès à la position, ou tapez des numéros d’arrêt.                 |
| Rien dans l’onglet Découverte                                         | Lisez le message de la page de configuration : il dit ce qui manque.                                        |
| « L’arrêt … n’est pas dans la liste des arrêts Kingston »             | Vérifiez le numéro (avec son S, s’il en a un). Un arrêt tout neuf arrive avec la version suivante.          |
| « Kingston a mal répondu ces derniers temps : prochain essai dans … » | Rien à faire : l’intégration réessaie d’elle-même à ce moment-là ; les appareils affichent 999 / `Inconnu`. |
| « Le flux temps réel Kingston est figé »                              | Rien à faire : le flux de la Ville est figé ; les appareils affichent 999 / `Inconnu` jusqu’à sa reprise.   |
| Un arrêt reste à 999                                                  | Aucun passage à venir (la nuit), ou un filtre de lignes qui ne correspond à aucune ligne de l’arrêt.        |

## Vie privée, données et licences

- La position de la maison sert seulement à chercher les arrêts proches, dans
  la liste d’arrêts livrée avec l’intégration : elle n’est envoyée nulle part.
- Contains information licensed under the Open Data Licence – City of
  Kingston (contient des informations sous licence
  [City of Kingston Open Data Licence 1.0](https://www.cityofkingston.ca/documents/10180/144997/CityofKingston_OpenDataLicense.pdf)) :
  le temps réel et les alertes sont listés sur
  [Open Data Kingston](https://opendatakingston.cityofkingston.ca/pages/a61191f75cc8422981d027d23c071e8f)
  sous cette licence. La liste des arrêts (mise à jour à chaque version)
  vient du GTFS statique de la Ville, publié sur le même serveur mais non
  listé au catalogue : il est lu sous la même licence de la Ville (comme le
  fait Transitous) ; le service open data de la Ville
  ([Open Data Kingston](https://opendatakingston.cityofkingston.ca/pages/a61191f75cc8422981d027d23c071e8f))
  peut le confirmer.
  Les données sont fournies « telles quelles » : la Ville de Kingston décline
  toute responsabilité pour des données inexactes ou incohérentes et ne donne
  aucune garantie.
- Kingston Transit et les noms de la Ville de Kingston sont des marques de
  leur titulaire ; cette intégration est non officielle, ni affiliée à la
  Ville de Kingston ou à Kingston Transit, ni approuvée par elles.
- Directions et descriptions des arrêts :
  [Transitous](https://transitous.org/sources/), un service communautaire
  gratuit, à partir des données de la Ville.
- Code de l’intégration : licence Apache 2.0.
