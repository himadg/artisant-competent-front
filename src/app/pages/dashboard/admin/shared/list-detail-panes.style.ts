// Même pattern que messaging.scss (liste/détail en overlay superposé sur mobile, slide en
// translateX) : en dessous de 768px, les 2 colonnes deviennent des panneaux superposés, pilotés
// par une classe `pane-hidden`/`pane-visible` sur un signal `mobileShowDetail`.
// `position: absolute` (pas `fixed`) relatif au conteneur de contenu du shell (position: relative)
// — ne couvre que la zone sous le header/la nav admin, qui restent donc toujours accessibles.
export const LIST_DETAIL_PANES_STYLE = `
  @media (max-width: 768px) {
    /* Cadre des panneaux : sans overflow hidden, le panneau décalé hors écran crée un scroll horizontal. */
    :host {
      position: relative;
      overflow: hidden;
    }

    .admin-list-pane,
    .admin-detail-pane {
      position: absolute;
      inset: 0;
      transition: transform 0.3s ease;
    }

    .admin-list-pane {
      z-index: 20;
      transform: translateX(0);
    }
    .admin-list-pane.pane-hidden {
      transform: translateX(-100%);
    }

    .admin-detail-pane {
      z-index: 30;
      transform: translateX(100%);
    }
    .admin-detail-pane.pane-visible {
      transform: translateX(0);
    }

    .admin-mobile-back {
      display: flex !important;
    }
  }

  .admin-mobile-back {
    display: none;
  }
`;
