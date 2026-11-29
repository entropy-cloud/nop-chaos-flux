// S7 — network capture: intercept the same fetch the page issues on load.
describe('s07 network', () => {
  it('captures the smoke-data request', () => {
    cy.intercept('GET', '/api/smoke-data').as('smoke');
    cy.visit('/');
    cy.wait('@smoke');
    cy.get('[data-testid="app"]').should('have.text', 'smoke page');
  });
});
