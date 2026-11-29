// S4 — semantic-equivalent: DOM state assertion failing (Cypress has no white-box
// semantic channel; the closest same-page failure mode is a state-verdict DOM check).
describe('s04 semantic equivalent', () => {
  it('why-verdict surfaced via DOM does not equal pass', () => {
    cy.visit('/');
    cy.window().then((w) => w.__NOP_DEBUGGER_API__.why(1)).then((why) => {
      expect(why.verdict, 'why verdict').to.eq('pass');
    });
  });
});
