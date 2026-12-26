import { useEffect } from "react";

import { setNavigationBarButtonsDark } from "../../modules/system-bars";

// Boutons Android (retour, accueil…) : foncés sur le fond clair de l'app,
// clairs dans les visionneuses photo au fond noir. Le module natif
// (modules/system-bars) garde ensuite cette couleur, quoi que fassent
// React Native et les autres bibliothèques.
//
// Limite connue : MIUI 12 (Android 11) reçoit bien le réglage mais ne
// l'affiche pas toujours ; les boutons peuvent y rester blancs.

let openViewers = 0;

// À appeler une fois au démarrage : installe la garde, boutons foncés.
export const startNavigationBarGuard = () => {
  setNavigationBarButtonsDark(openViewers === 0);
};

// Boutons clairs tant que la visionneuse est ouverte.
export const useViewerNavigationBar = (isOpen: boolean) => {
  useEffect(() => {
    if (!isOpen) return;

    openViewers += 1;
    setNavigationBarButtonsDark(false);
    return () => {
      openViewers -= 1;
      setNavigationBarButtonsDark(openViewers === 0);
    };
  }, [isOpen]);
};
