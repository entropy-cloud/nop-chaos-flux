// S8 — video artifact (recording on, spec fails like s01).
describe('s08 video', () => {
  it('text assertion matches expected-but-different', () => {
    cy.visit('/');
    cy.get('[data-testid="app"]').should('have.text', 'expected-but-different');
  });
});
