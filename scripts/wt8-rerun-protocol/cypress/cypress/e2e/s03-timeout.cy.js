// S3 — command timeout.
describe('s03 timeout', () => {
  it('waits for an element that never appears', () => {
    cy.visit('/');
    cy.get('[data-testid="never-appears"]', { timeout: 1500 });
  });
});
