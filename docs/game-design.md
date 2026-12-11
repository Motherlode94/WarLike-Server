# Game Design — passerelle administrateur

Le module privé est développé dans Motherlode94/WarLike-Gaming, dossier design/. URL canonique : https://warlike-server.pages.dev/game-design/ . Le Worker warlike-game-design doit exister avant le déploiement de cette passerelle et exposer le point d'entrée de service nommé GameDesignGateway. Pas de nouvelle base D1, pas de nouveau mot de passe, pas de jeton Engine ni de changement des identifiants du propriétaire.

Le Server vérifie le cookie natif et le rôle owner pour chaque route et asset, y compris les appels d'API et les écritures. Les sessions expirées ou révoquées sont refusées. La passerelle retire les informations d'authentification avant l'appel interne, contrôle les méthodes, les chemins, l'origine des écritures et les tailles. Aucune route n'est ouverte au public. La CI de l'application Server ne doit pas se connecter au vrai catalogue ; le test navigateur Academy/Business supprime la liaison dans sa configuration locale isolée, et les tests Node couvrent la passerelle avec un faux service.

Le déploiement de Gaming Public reste indépendant. Les enregistrements privés ne doivent jamais être copiés dans un dépôt public ni publiés automatiquement.
