// Same failure mode as flux s01 against the shared target page.
describe('s10 annotations', () => {
  it('text assertion matches expected-but-different', () => {
    cy.visit('/');
    cy.get('[data-testid="app"]').should('have.text', 'expected-but-different');
  });
});
