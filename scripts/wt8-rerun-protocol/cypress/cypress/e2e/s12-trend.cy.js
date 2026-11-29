// S12 — trend: same spec repeated runs, duration read from junit history.
describe('s12 trend', () => {
  it('text assertion matches expected-but-different', () => {
    cy.visit('/');
    cy.get('[data-testid="app"]').should('have.text', 'expected-but-different');
  });
});
