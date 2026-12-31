// Même pattern que ProfessionalMessagesSection (:host flex column + height 100%) pour qu'une
// section direction remplisse la hauteur restante du shell au lieu de se limiter à son contenu.
export const FILL_HEIGHT_HOST_STYLE = `
  :host {
    display: flex;
    flex-direction: column;
    flex: 1;
    height: 100%;
    min-height: 0;
  }
`;
